# Mirušā koda atskaite (2026-12)

Ģenerēts: 2026-12-04 ar `node scripts/dead-code-report.mjs`. **Nekas nav dzēsts** - tikai izpēte pirms Nila/Claude lēmuma.

## Kopsavilkums

| Kategorija | Skaits | Piezīme |
| --- | ---: | --- |
| (a) Orķāna faili `app/`, `components/`, `lib/` | 61 | 40 ar pārliecību **droši** |
| (a) Tikai testi importē | 21 | **jāpārbauda** |
| (b) Neizmantoti eksporti (heuristika) | 5389 | 63 **droši** (bez `import *` mērķiem) |
| (c) `process.env` kodā, nav `.env.example` | 88 | tikai nosaukumi |
| (c) `.env.example`, nav lasījuma kodā/scripts | 72 | var būt dokumentācija / rezerve |
| (d) API `route.ts` bez teksta atsauces | 23 | nav cron vai fetch virknes |

## Metode un ierobežojumi

- Importu grafs: statiskie `import` / `export from` / `import()` virknes, ceļš `@/*` no `tsconfig`.
- **Nav** pilnas TypeScript programmas analīzes; iespējami apmēram 5-15 % nepatiesi pozitīvi/negatīvi.
- Next.js ieejas punkti izslēgti: `page`, `layout`, `route`, `middleware`, u. c.
- `vitest.config.ts` `setupFiles` uzskatīti par „importētājiem”.
- Eksporti: `import * as` uzskata moduli par „visi lietoti”.
- API: meklē `/api/...`, bāzes ceļu un (`leaf` + `/api/`) kodā, testos un `scripts/`; `vercel.json` crons atsevišķi.

## (a) Top 20 faili - droši orķāni (pēc izmēra)

| Fails | Izmērs | Piezīme |
| --- | --- | --- |
| `components/iriss/IrissStaggerShell.tsx` | 15.0 KiB | Nav importētāju visā repozitorijā |
| `components/admin/AdminOutvinDataSourcesCard.tsx` | 11.6 KiB | Nav importētāju visā repozitorijā |
| `components/b2b/B2bPartnerPricingCard.tsx` | 10.7 KiB | Nav importētāju visā repozitorijā |
| `components/home/v6/HomeCaseTimeline.tsx` | 8.2 KiB | Nav importētāju visā repozitorijā |
| `components/admin/AdminAutoRecordsPdfUpload.tsx` | 7.0 KiB | Nav importētāju visā repozitorijā |
| `components/admin/IrissLogisticsHomeClient.tsx` | 6.7 KiB | Nav importētāju visā repozitorijā |
| `components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx` | 6.0 KiB | Nav importētāju visā repozitorijā |
| `components/admin/IrissOrderClientDataCard.tsx` | 5.6 KiB | Nav importētāju visā repozitorijā |
| `components/admin/AdminOrderVinScanDashboardCards.tsx` | 5.3 KiB | Nav importētāju visā repozitorijā |
| `components/admin/AdminOrderProgressNav.tsx` | 4.6 KiB | Nav importētāju visā repozitorijā |
| `lib/history-reports-compare.ts` | 4.5 KiB | Nav importētāju visā repozitorijā |
| `components/IrissSection.tsx` | 4.5 KiB | Nav importētāju visā repozitorijā |
| `components/admin/AdminSavableAttachmentRow.tsx` | 3.6 KiB | Nav importētāju visā repozitorijā |
| `components/admin/IrissClientFinancingSection.tsx` | 3.6 KiB | Nav importētāju visā repozitorijā |
| `lib/admin-header-gradients.ts` | 3.1 KiB | Nav importētāju visā repozitorijā |
| `lib/iriss-logistics-maps-v4.ts` | 2.7 KiB | Nav importētāju visā repozitorijā |
| `lib/carvertical-report-html.ts` | 2.3 KiB | Nav importētāju visā repozitorijā |
| `components/admin/IrissAdminSidebarNav.tsx` | 2.2 KiB | Nav importētāju visā repozitorijā |
| `components/admin/IrissPavadzimesPlateStrip.tsx` | 2.0 KiB | Nav importētāju visā repozitorijā |
| `components/CompanyLegalOneLine.tsx` | 1.7 KiB | Nav importētāju visā repozitorijā |

## (a) Orķāni - jāpārbauda (tikai testi)

| Fails | Izmērs | Piezīme |
| --- | --- | --- |
| `lib/__fixtures__/auction-text-translations/samples.ts` | 10.7 KiB | Tikai testi (lib/auction-text-translations.test.ts) |
| `lib/ai-eval/golf-gte-fixture.ts` | 2.7 KiB | Tikai testi (lib/admin-ai-dispatch.test.ts, lib/ai-eval/golf-regression.test.ts, lib/ai-eval/j26-prompt-hygiene.test.ts) |
| `lib/ai-eval/prompt-sizes.ts` | 1.9 KiB | Tikai testi (lib/ai-eval/prompt-sizes.test.ts) |
| `lib/average-annual-mileage.ts` | 12.7 KiB | Tikai testi (lib/average-annual-mileage.test.ts) |
| `lib/b2b-company-verify-fixtures.ts` | 2.9 KiB | Tikai testi (lib/admin-b2b-action-render.test.ts, lib/b2b-company-verify-client.test.ts, lib/b2b-company-verify.test.ts) |
| `lib/carfax-eu-subaru.fixtures.ts` | 6.0 KiB | Tikai testi (lib/carfax-eu-us-dedup.test.ts) |
| `lib/carfax-us-report-parse.fixtures.ts` | 7.2 KiB | Tikai testi (lib/carfax-eu-us-dedup.test.ts, lib/carfax-inbox.test.ts, lib/carfax-us-2026-12-02.test.ts) |
| `lib/carvertical-pdf-parse.fixtures.ts` | 2.3 KiB | Tikai testi (lib/carvertical-pdf-parse.test.ts) |
| `lib/client-report-lv-residue.fixtures.ts` | 7.8 KiB | Tikai testi (lib/client-report-lv-residue.test.ts, lib/client-report-regresija-26-11.test.ts, lib/izsolu-bildes-dublikati-27-11.test.ts, lib/pdf-mileage-history.test.ts) |
| `lib/contrast-on-black.ts` | 1.1 KiB | Tikai testi (lib/contrast-on-black.test.ts, lib/iriss-contrast-touch-j68.test.ts, lib/ui-a11y-proposals.test.ts) |
| `lib/country-normalization-timeline.fixture.ts` | 4.1 KiB | Tikai testi (lib/country-normalization-timeline.test.ts) |
| `lib/dealer-major-works.prod-corpus.fixture.ts` | 5.0 KiB | Tikai testi (components/admin/AdminDealerMajorWorksEditor.test.tsx, lib/dealer-major-works-overrides.test.ts, lib/dealer-major-works.test.ts, lib/pdf-dealer-major-i18n.test.ts) |
| `lib/dealer-major-works.volvo-xc90.fixture.ts` | 3.1 KiB | Tikai testi (lib/dealer-major-works.test.ts, lib/pdf-dealer-major-i18n.test.ts, lib/pdf-dealer-timeline.test.ts) |
| `lib/marketplace/paths.ts` | 0.9 KiB | Tikai testi (lib/marketplace/paths.test.ts) |
| `lib/owner-mileage-periods.fixtures.ts` | 5.4 KiB | Tikai testi (lib/owner-mileage-periods.test.ts) |
| `lib/test-process-env.ts` | 0.3 KiB | Tikai testi (lib/admin-google-state-edge.test.ts, lib/autodna-api.test.ts, lib/b2b-demo-admin-secret.test.ts, lib/consultation-recovery-artis-milicins.test.ts) |
| `lib/test-render.ts` | 0.7 KiB | Tikai testi (components/OrderUpsellPayButton.test.tsx, components/admin/AdminAtraParbaudePage.test.tsx, components/admin/AdminAuctionArchiveView.test.tsx, components/admin/AdminAuditSendDialog.test.tsx) |
| `lib/vin-scan/__fixtures__/ecsdd-smartid-2026-11-26.ts` | 4.8 KiB | Tikai testi (components/admin/vin-scan-v4/AdminVinScanV4.test.tsx, lib/vin-scan/ecsdd-ltab-kopsavilkums-2026-11-26.test.ts) |
| `lib/vin-scan/browser-click-policy.ts` | 0.7 KiB | Tikai testi (lib/carvertical-purchase.test.ts, lib/vin-scan/userscript-sync.test.ts) |
| `lib/vin-scan/test-helpers/import-graph.ts` | 5.2 KiB | Tikai testi (lib/autodna-auto.test.ts, lib/carvertical-auto.test.ts, lib/carvertical-purchase.test.ts, lib/vin-scan/camera-frame.test.ts) |
| `lib/vin-scan/test-helpers/userscript-vm.ts` | 14.2 KiB | Tikai testi (components/admin/AdminOrderVinScanCard.test.tsx, lib/carvertical-purchase.test.ts, lib/kfzgutachten/kfzgutachten-userscript.test.ts, lib/vin-scan/userscript-admin-scope.test.ts) |

## (b) Neizmantoti eksporti (izlase, droši)

Pilns saraksts JSON: `.data/dead-code-report.json` (nav git).

| Fails | Eksports | Veids |
| --- | --- | --- |
| `components/CompanyLegalDisclosure.tsx` | CompanyLegalDisclosure | function |
| `components/CompanyLegalOneLine.tsx` | CompanyLegalOneLine | function |
| `components/Faq.tsx` | Faq | function |
| `components/IrissSection.tsx` | IrissSection | function |
| `components/admin/AdminAiStreamPreview.tsx` | AdminAiStreamPreview | function |
| `components/admin/AdminAutoRecordsPdfUpload.tsx` | AdminAutoRecordsPdfUpload | function |
| `components/admin/AdminGradientHeaderBar.tsx` | AdminGradientHeaderBar | function |
| `components/admin/AdminOrderProgressNav.tsx` | AdminOrderProgressSidebar | function |
| `components/admin/AdminOrderProgressNav.tsx` | AdminOrderProgressNavStrip | function |
| `components/admin/AdminOrderVinScanDashboardCards.tsx` | AdminOrderVinScanDashboardCards | function |
| `components/admin/AdminOutvinDataSourcesCard.tsx` | AdminOutvinDataSourcesCard | function |
| `components/admin/AdminSavableAttachmentRow.tsx` | AdminSavableAttachmentRow | function |
| `components/admin/IrissAdminSidebarNav.tsx` | IrissAdminSidebarNav | function |
| `components/admin/IrissClientFinancingSection.tsx` | IrissClientFinancingSection | function |
| `components/admin/IrissListingPlatformChipsInline.tsx` | IrissListingPlatformChipsInline | function |
| `components/admin/IrissLogisticsAppShell.tsx` | IrissLogisticsAppShell | function |
| `components/admin/IrissLogisticsHomeClient.tsx` | IrissLogisticsHomeClient | function |
| `components/admin/IrissOfferFieldTag.tsx` | IrissOfferFieldTag | function |
| `components/admin/IrissOrderClientDataCard.tsx` | IrissOrderClientDataCard | function |
| `components/admin/IrissPasutijumiNewFab.tsx` | IrissPasutijumiNewFab | function |
| `components/admin/IrissPavadzimesPlateStrip.tsx` | IrissPavadzimesPlateStrip | function |
| `components/admin/IrissScanNewFab.tsx` | IrissScanNewFab | function |
| `components/admin/IrissSpecChoiceSelect.tsx` | IrissSpecChoiceSelect | function |
| `components/admin/UnifiedMileageIframe.tsx` | UnifiedMileageIframe | function |
| `components/admin/iriss-lv-transit-plate-font.ts` | irissLvTransitPlateFont | const |
| `components/b2b/B2bPartnerPricingCard.tsx` | B2bPartnerPricingCard | function |
| `components/b2b/B2bPartnerReportsInfo.tsx` | B2bPartnerReportsInfo | function |
| `components/demo/azvin/AzvinBrandMark.tsx` | AzvinBrandMark | function |
| `components/home/v6/HomeCaseTimeline.tsx` | HomeCaseTimeline | function |
| `components/icons/SectionLineIcon.tsx` | SectionLineIcon | function |
| `components/iriss/IrissStaggerShell.tsx` | IrissStaggerShell | function |
| `components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx` | Tp5DesktopFeatureIconRow | function |
| `lib/admin-header-gradients.ts` | NEUTRAL_AVOTU_HEADER_BG | const |
| `lib/admin-header-gradients.ts` | LISTING_ANALYSIS_HEADER_BG | const |
| `lib/admin-header-gradients.ts` | LISTING_ANALYSIS_BODY_BG | const |
| `lib/admin-header-gradients.ts` | APPROVED_BY_IRISS_HEADER_BG | const |
| `lib/admin-header-gradients.ts` | APPROVED_BY_IRISS_BODY_BG | const |
| `lib/admin-header-gradients.ts` | VENDOR_FALLBACK_HEADER_BG | const |
| `lib/admin-header-gradients.ts` | SOURCE_BLOCK_HEADER_BG | const |
| `lib/admin-header-gradients.ts` | SOURCE_BLOCK_HEADER_TEXT_CLASS | const |

## (c) Env: kodā lasīts, nav `.env.example`

| Mainīgais | Pārliecība |
| --- | --- |
| `ADMIN_BG_JOBS` | jāpārbauda |
| `ADMIN_BG_JOBS_DIR` | jāpārbauda |
| `ADMIN_COPILOT_CHAT_BLOB_PREFIX` | jāpārbauda |
| `ADMIN_COPILOT_CHAT_DIR` | jāpārbauda |
| `ADMIN_IRISS_LIMITS_BLOB_PREFIX` | jāpārbauda |
| `ADMIN_IRISS_LIMITS_DIR` | jāpārbauda |
| `ADMIN_IRISS_LOGISTICS_BLOB_PREFIX` | jāpārbauda |
| `ADMIN_MOBILE_SHOT_DIR` | jāpārbauda |
| `ADMIN_MOBILE_TEST_URL` | jāpārbauda |
| `ADMIN_ORDER_DRAFT_CACHE_TTL_MS` | jāpārbauda |
| `ADMIN_PKD_INVOICE_DIR` | jāpārbauda |
| `ADMIN_STRIPE_DETAIL_CACHE_TTL_MS` | jāpārbauda |
| `ADMIN_STRIPE_INDEX_HARD_TTL_MS` | jāpārbauda |
| `ADMIN_STRIPE_INDEX_SOFT_TTL_MS` | jāpārbauda |
| `ADMIN_STRIPE_PAID_LIST_CACHE_TTL_MS` | jāpārbauda |
| `ADMIN_WORKSPACE_VERIFY_PERSIST` | jāpārbauda |
| `ALLOW_ADMIN_MOBILE_SHELL_TEST` | jāpārbauda |
| `ARTIFACT_DIR` | jāpārbauda |
| `AUTODNA_RELAY_TOKEN` | jāpārbauda |
| `AUTODNA_RELAY_URL` | jāpārbauda |
| `AWS_LAMBDA_FUNCTION_NAME` | jāpārbauda |
| `B2B_INVOICE_SELLER_BANK` | jāpārbauda |
| `BILUPPGIFTER_API_KEY` | jāpārbauda |
| `CAPTURE_BASE_URL` | jāpārbauda |
| `CAPTURE_DZ_LOGO_ARTIFACT` | jāpārbauda |
| `CAPTURE_IRISS_M7B` | jāpārbauda |
| `CAPTURE_IRISS_M7B_PROD` | jāpārbauda |
| `CARVERTICAL_RELAY_TOKEN` | jāpārbauda |
| `CARVERTICAL_RELAY_URL` | jāpārbauda |
| `CHROME_PATH` | jāpārbauda |
| `CI` | jāpārbauda (platforma) |
| `COPILOT_MODEL` | jāpārbauda |
| `COPILOT_MONTHLY_USD_CAP` | jāpārbauda |
| `CSDD_BASE_URL` | jāpārbauda |
| `CSDD_CACHE_TTL_MS` | jāpārbauda |
| `CSDD_MAX_PER_MINUTE` | jāpārbauda |
| `CSDD_PAID_AUTO_B2B_ENABLED` | jāpārbauda |
| `CSDD_PAID_AUTO_DAILY_MAX` | jāpārbauda |
| `CSDD_PAID_AUTO_ENABLED` | jāpārbauda |
| `CSDD_PDF_INBOX_TOKEN` | jāpārbauda |
| `CSDD_RELAY_HOST` | jāpārbauda |
| `CSDD_RELAY_PORT` | jāpārbauda |
| `CSDD_WS_PASSWORD` | jāpārbauda |
| `CSDD_WS_USER` | jāpārbauda |
| `DEALER_CHECK_BLOB_PREFIX` | jāpārbauda |
| `DEALER_CHECK_DIR` | jāpārbauda |
| `DEALER_INGEST_CAPTURE_OUT` | jāpārbauda |
| `DROPBOX_CSDD_REGISTRS_PATH` | jāpārbauda |
| `ECSDD_SMS_TRIGGER_EMAIL` | jāpārbauda |
| `GOOGLE_MAPS_GEOCODING_API_KEY` | jāpārbauda |
| `IRISS_AUTOPARKS_V2_STAFF` | jāpārbauda |
| `IRISS_LISTINGS_READ_CACHE_TTL_MS` | jāpārbauda |
| `IRISS_PASUTIJUMI_BLOB_BACKUP_TRIM_MIN_INTERVAL_MS` | jāpārbauda |
| `IRISS_SCAN_BLOB_LIST_CACHE_TTL_MS` | jāpārbauda |
| `IRISS_TAME_COMMISSION_ALLOW_BLOB` | jāpārbauda |
| `IRISS_TAME_COMMISSION_DIR` | jāpārbauda |
| `NETLIFY` | jāpārbauda |
| `NEXT_PUBLIC_` | jāpārbauda |
| `NEXT_PUBLIC_DEALER_COVERAGE_HINT` | jāpārbauda |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | jāpārbauda |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | jāpārbauda |
| `NODE_ENV` | jāpārbauda (platforma) |
| `ONEAUTO_DAILY_ALERT_EUR` | jāpārbauda |
| `PREVIEW_URL` | jāpārbauda |
| `PROD_OFFER_URL` | jāpārbauda |
| `PROVIN_DNA_SEARCH_HTML_OUT` | jāpārbauda |
| `RAIL_CAPTURE_OUT` | jāpārbauda |
| `RAIL_MOCKUP_OUT` | jāpārbauda |
| `REPORT_RECIPIENT_BLOCKLIST` | jāpārbauda |
| `REVIEW_ASK_AUTO_DISABLED` | jāpārbauda |
| `SCREENSHOT_DIR` | jāpārbauda |
| `TIMELINE_CAPTURE_OUT` | jāpārbauda |
| `TIMING_REPORT` | jāpārbauda |
| `UNIT_FACT_CHECK_AI` | jāpārbauda |
| `VAPID_PRIVATE_KEY` | jāpārbauda |
| `VAPID_PUBLIC_KEY` | jāpārbauda |
| `VAPID_SUBJECT` | jāpārbauda |
| `VENDOR_PDF_EVAL_DIR` | jāpārbauda |
| `VERCEL` | jāpārbauda (platforma) |
| `VERCEL_ENV` | jāpārbauda (platforma) |
| `VERCEL_TOKEN` | jāpārbauda (platforma) |
| `VERCEL_URL` | jāpārbauda (platforma) |
| `VIN_MEMORY_LOT_VIN_BATCH` | jāpārbauda |
| `VIN_SCAN_BLOB_PREFIX` | jāpārbauda |
| `VIN_SCAN_DIR` | jāpārbauda |
| `VIN_SCAN_HEALTH` | jāpārbauda |
| `VITEST` | jāpārbauda |
| `VITEST_ALLOW_PROD_BLOB` | jāpārbauda |

## (c) Env: `.env.example`, nav lasījuma kodā/scripts

| Mainīgais | Pārliecība |
| --- | --- |
| `ADIFY_PROXY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `ADMIN_COSTS_EUR_TO_USD` | jāpārbauda (dokumentācija / rezerve) |
| `ALLOW_COST_BANDS` | jāpārbauda (dokumentācija / rezerve) |
| `ANTICAPTCHA_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `AUTOPARKS_DROPBOX` | jāpārbauda (dokumentācija / rezerve) |
| `AUTOPARKS_DROPBOX_DZA_ROOT` | jāpārbauda (dokumentācija / rezerve) |
| `AUTOPARKS_DROPBOX_ROOT` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_PREVIEW_SEED` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_SEED_COMPANY` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_SEED_EMAIL` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_SEED_PASSWORD` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_SESSION_SECRET` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_DEMO_TENANT_WRAP_SECRET` | jāpārbauda (dokumentācija / rezerve) |
| `B2B_PARTNER_SESSION_SECRET` | jāpārbauda (dokumentācija / rezerve) |
| `CAPMONSTER_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `CONSULTATION_RECOVERY_EMAIL` | jāpārbauda (dokumentācija / rezerve) |
| `CONSULTATION_RECOVERY_PHONE` | jāpārbauda (dokumentācija / rezerve) |
| `COST_UNIT_USD_AUTODNA` | jāpārbauda (dokumentācija / rezerve) |
| `COST_UNIT_USD_CARFAX` | jāpārbauda (dokumentācija / rezerve) |
| `COST_UNIT_USD_CARVERTICAL` | jāpārbauda (dokumentācija / rezerve) |
| `COST_UNIT_USD_ONEAUTO` | jāpārbauda (dokumentācija / rezerve) |
| `COST_UNIT_USD_STATVIN` | jāpārbauda (dokumentācija / rezerve) |
| `CSDD_RELAY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `ECARSTRADE_PASS` | jāpārbauda (dokumentācija / rezerve) |
| `ECARSTRADE_USER` | jāpārbauda (dokumentācija / rezerve) |
| `ECSDD_AUTO_ENABLED` | jāpārbauda (dokumentācija / rezerve) |
| `ECSDD_RELAY_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `ECSDD_RELAY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_AIVARS_API_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_AIVARS_WAKE_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_AIVARS_WAKE_URL` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_AUTOBID_MAX_PAGES` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_ECARSTRADE_MAX_PAGES` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_FETCH_CONCURRENCY` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_FETCH_TIMEOUT_MS` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_MAX_SOURCES_PER_RUN` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_RELAY_MAX_PAGES` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_RELAY_TIMEOUT_MS` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_RELAY_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_RELAY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LISTINGS_TIME_BUDGET_MS` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_LOGISTICS_UPLOAD_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `IRISS_WAYBILL_AUTO` | jāpārbauda (dokumentācija / rezerve) |
| `JINA_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `JOJ_API_BASE_URL` | jāpārbauda (dokumentācija / rezerve) |
| `JOJ_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `LISTING_HISTORY_RELAY_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `LISTING_HISTORY_RELAY_URLS` | jāpārbauda (dokumentācija / rezerve) |
| `LTAB_AUTO_ENABLED` | jāpārbauda (dokumentācija / rezerve) |
| `LTAB_RELAY_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `LTAB_RELAY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `MARKETPLACE_PROVIDER_AUTOSCOUT24` | jāpārbauda (dokumentācija / rezerve) |
| `MARKETPLACE_PROVIDER_MOBILEDE` | jāpārbauda (dokumentācija / rezerve) |
| `MNT_RELAY_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `MNT_RELAY_URL` | jāpārbauda (dokumentācija / rezerve) |
| `NEXT_PUBLIC_PROVIN_SELECT_PUBLIC` | jāpārbauda (dokumentācija / rezerve) |
| `NEXT_PUBLIC_TRAINING_V2` | jāpārbauda (dokumentācija / rezerve) |
| `PROVIN_AUTO_SOURCES_COMPARISON` | jāpārbauda (dokumentācija / rezerve) |
| `PROV_ORDERS_DROPBOX_ROOT` | jāpārbauda (dokumentācija / rezerve) |
| `SPECKR_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `STRIPE_PRICE_MINI` | jāpārbauda (dokumentācija / rezerve) |
| `STRIPE_PRICE_PLUS` | jāpārbauda (dokumentācija / rezerve) |
| `STRIPE_PRICE_PREMIUM` | jāpārbauda (dokumentācija / rezerve) |
| `THANKS_SESSION_SECRET` | jāpārbauda (dokumentācija / rezerve) |
| `THECARAPI_ADMIN_ENABLED` | jāpārbauda (dokumentācija / rezerve) |
| `THECARAPI_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `THECARAPI_BASE_URL` | jāpārbauda (dokumentācija / rezerve) |
| `THECARAPI_VIN_SCAN_ENABLED` | jāpārbauda (dokumentācija / rezerve) |
| `TWOCAPTCHA_API_KEY` | jāpārbauda (dokumentācija / rezerve) |
| `UPSTASH_REDIS_REST_TOKEN` | jāpārbauda (dokumentācija / rezerve) |
| `UPSTASH_REDIS_REST_URL` | jāpārbauda (dokumentācija / rezerve) |
| `gemini` | jāpārbauda (dokumentācija / rezerve) |

## (d) API maršruti bez acīgas atsauces kodā

| Ceļš | Fails | Piezīme |
| --- | --- | --- |
| `/api/admin/b2b-demo/tenants/[tenantId]` | `app/api/admin/b2b-demo/tenants/[tenantId]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/invoice/[sessionId]/pdf` | `app/api/admin/invoice/[sessionId]/pdf/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites` | `app/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-autoparks-v2/main-foto-atiestatit` | `app/api/admin/iriss-autoparks-v2/main-foto-atiestatit/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai` | `app/api/admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-logistics/autoparks/dropbox-migrate` | `app/api/admin/iriss-logistics/autoparks/dropbox-migrate/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]` | `app/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]` | `app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/iriss-piedavajumi/[id]/foto/[n]` | `app/api/admin/iriss-piedavajumi/[id]/foto/[n]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/listing-peeks/open-count` | `app/api/admin/listing-peeks/open-count/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/message-templates/[id]/history/[ts]` | `app/api/admin/message-templates/[id]/history/[ts]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/order-draft/seed-from-stripe` | `app/api/admin/order-draft/seed-from-stripe/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/orders/active-count` | `app/api/admin/orders/active-count/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/orders/unread-ids` | `app/api/admin/orders/unread-ids/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/partners/unseen-count` | `app/api/admin/partners/unseen-count/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/admin/pkd-commission-invoice/[invoiceId]` | `app/api/admin/pkd-commission-invoice/[invoiceId]/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/b2b-demo/me` | `app/api/b2b-demo/me/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/b2b-demo/orders/[id]/offer/[offerId]/pdf` | `app/api/b2b-demo/orders/[id]/offer/[offerId]/pdf/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/b2b-demo/orders/[id]/pdf` | `app/api/b2b-demo/orders/[id]/pdf/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/cron/contradiction-dismissed-digest` | `app/api/cron/contradiction-dismissed-digest/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/ecsdd/paid-sms` | `app/api/ecsdd/paid-sms/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/iriss/aivars/ttr` | `app/api/iriss/aivars/ttr/route.ts` | Nav teksta atsauces kodā/scripts |
| `/api/provin-select-consultation` | `app/api/provin-select-consultation/route.ts` | Nav teksta atsauces kodā/scripts |

## Riski pirms dzēšanas

1. **Dinamiska maršrutu salikšana** - `fetch(`/api/${segment}`)` var neatspoguļoties teksta meklēšanā; API saraksts (d) ir konservatīvs.
2. **Ārējie izsaukumi** - cron ārpus `vercel.json`, Vercel integrācijas, partneru webhooki, mobilās aplikācijas.
3. **Barrel faili** - `export { X } from` var maskēt tiešu importu; pirms dzēšanas pārbaudīt re-export ķēdes.
4. **Nākotnes UI** - orķāni `components/*` var būt sagatavoti maketiem (piem. `CompanyLegal*`) pat ja šobrīd neko neimportē.
5. **Tikai testos** - produkcijas kods var būt miris, bet testi vēl sedz specifikāciju; dzēšot failu, jāsaskaņo ar testiem.
6. **`.env.example`** - mainīgais tikai dokumentācijā var joprojām būt vajadzīgs jaunām funkcijām.

## Ieteicamā nākamā darbība

1. Nila/Claude apstiprinājums prioritāšu sarakstam (sākt ar lielākajiem **droši** orķāņiem `components/`).
2. API (d): manuāli pārbaudīt 2-3 maršrutus ar `rg` pēc pēdējā segmenta un admin UI plūsmām.
3. Pēc dzēšanas lēmuma - atsevišķs PR ar testiem un bez šīs atskaites auto-dzēšanas.
