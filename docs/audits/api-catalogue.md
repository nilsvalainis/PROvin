# Iekšējo API maršrutu katalogs (audits, 1. solis)

Datums: 2026-12-04. Apjoms: statisks lasījums `app/api/**/route.ts`.

**2. solis (2026-12-04):** drošie labojumi PR #1719. Zināmais parāds **22 → 15** (`API_CATALOGUE_KNOWN_DEBT_COUNT`; API-003 daļēji, palicis it.todo). Uzvedības maiņa: tikai kļūdu kodi (`method_not_allowed`, `invalid_json`, cron 401/403 secība TTL maršrutā) un vienots cron Bearer vārts; bez maksājumu, publiskās virsmas vai IRISS middleware izmaiņām.

## Kopsavilkums

| Rādītājs | Vērtība |
|---|---|
| Maršrutu faili | 432 |
| POST handleri | 285 |
| GET handleri | 236 |
| Blakus route.test.ts | 7 |
| Ar netiešu testu (lib, aptuveni) | 130 |
| Zonas: admin | 319 |
| Zonas: cron | 28 |
| Zonas: partner | 23 |
| Zonas: publisks | 35 |

### Auth zonas (saīsinājums)

- **admin_middleware_plus_handler**: Admin: middleware (`/api/admin/*`) + handler require* / getAdminOrStaffActor
- **cron**: Cron: Bearer CRON_SECRET vai projekta helper
- **webhook**: Webhook: paraksts / kopīgs noslēpums
- **partner**: Partner: middleware CSRF + B2B sesija
- **b2b_demo**: B2B demo: atsevišķa demo sesija
- **iriss**: IRISS ārējie: token / sync secret
- **public_checkout**: Publisks checkout
- **public_other**: Publisks cits

Middleware admin vārti: `middleware.ts` matcher `/api/admin/:path*`; detaļas `lib/admin-api-gate.ts`, testi `lib/middleware-admin-gate.test.ts`, IRISS otrais slānis `lib/iriss-lomu-simulacija.test.ts`.

## Pilna tabula

| Maršruts | Metodes | Auth zona | Handler aizsargs | Validācija | Tests | Klienti (paraugi) |
|---|---|---|---|---|---|---|
| `/api/ad-visit` | POST, GET | public_other | nē | light | nē | ./lib/ad-visit-client.ts |
| `/api/admin/ad-attribution/export` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAdsAttributionCard.tsx |
| `/api/admin/ad-spend` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAdsAttributionCard.tsx |
| `/api/admin/adify-history` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./lib/admin-listing-history-client.ts |
| `/api/admin/affected-client-reports` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/ai-polish-lv` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAiPolishTextareaShell.tsx, ./lib/admin-ai-polish-lv.ts |
| `/api/admin/ai/fact-check-fix` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/fact-check-ai-fix.test.ts, ./lib/fact-check-ai-fix-client.ts |
| `/api/admin/ai/fact-check` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/fact-check-ai-fix.test.ts, ./lib/ai-eval/prompt-invariants.test.ts |
| `/api/admin/ai/flashmax-final-review` | POST | admin_middleware_plus_handler | jā | light | nē | ./lib/flash-max-final-review-client.ts |
| `/api/admin/ai/incidents-summary` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./lib/admin-flash-max.ts |
| `/api/admin/ai/inspection-recommendations` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/ai/listing-field-comment` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminListingAnalysisSourceBlock.tsx, ./lib/admin-flash-max.ts |
| `/api/admin/ai/listing-peek-comment` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/AdminListingPeekCommentComposer.tsx |
| `/api/admin/ai/mileage-comment` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/ai/oneauto-translate` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminAutoRecordsSourceBlock.tsx |
| `/api/admin/ai/price-analysis` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/ai/seller-analysis` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/AdminListingAnalysisSourceBlock.tsx |
| `/api/admin/ai/source-comment` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/ai/sources-comparison` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./lib/admin-flash-max.ts |
| `/api/admin/ai/summary-analysis` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-ai-draft-fields.test.ts, ./lib/ai-eval/prompt-invariants.test.ts |
| `/api/admin/ai/technical-risk-analysis` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-ai-draft-fields.test.ts, ./lib/ai-eval/prompt-invariants.test.ts |
| `/api/admin/ai/tirgus-market` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/asv-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/asv-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminAsvSourceBlock.tsx |
| `/api/admin/auction-archive-offer` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./components/admin/AdminAuctionArchive.tsx |
| `/api/admin/auction-archive-report` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./components/admin/AdminAuctionArchiveReport.tsx |
| `/api/admin/auction-text-translate` | GET, POST, PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./lib/registry-foreign-text-client.ts |
| `/api/admin/audit-deadline-complete` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAuditDeadlineCell.tsx, ./lib/admin-audit-complete-client.ts |
| `/api/admin/audit-knowledge` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAuditKnowledgePanelV2.tsx, ./components/admin/AdminAuditKnowledgePanel.tsx |
| `/api/admin/audit-result-color` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAuditResultColorControl.tsx |
| `/api/admin/auto-records-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/auto-records-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminDealerPhotos.tsx |
| `/api/admin/autodna/download` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/autodna/fona/apply` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/autodna-auto.test.ts, ./components/admin/AdminAutodnaAutoPanel.tsx |
| `/api/admin/autodna/fona/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminAutodnaAutoPanel.tsx |
| `/api/admin/autodna/fona` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./lib/autodna-auto.test.ts, ./components/admin/AdminAutodnaAutoPanel.tsx |
| `/api/admin/autodna/get-report` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | - |
| `/api/admin/autodna/order-status` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/b2b-demo/tenants/{tenantId}/owners` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/b2b-demo/tenants/{tenantId}` | DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminB2bDemoTenantsPanel.tsx |
| `/api/admin/b2b-demo/tenants` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminB2bDemoTenantsPanel.tsx, ./lib/admin-api-gate.test.ts |
| `/api/admin/badges` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissMobileMenuHome.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/bg-jobs` | GET, POST | admin_middleware_plus_handler | jā | none_visible | lib test | ./next.config.ts, ./lib/admin-bg-jobs-resume.test.ts |
| `/api/admin/blog-comments` | GET, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminBlogPostEditor.tsx |
| `/api/admin/blog-posts` | GET, POST, PUT, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/CreateBlogPostButton.tsx, ./components/admin/AdminBlogPostEditor.tsx |
| `/api/admin/business-links` | POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminBusinessLinkButton.tsx, ./lib/business-link-routes.test.ts |
| `/api/admin/carfax/inbox` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminCarfaxSourceBlock.tsx |
| `/api/admin/carvertical/apply` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/carvertical-auto.test.ts, ./components/admin/AdminCarVerticalAutoPanel.tsx |
| `/api/admin/carvertical/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminCarVerticalAutoPanel.tsx |
| `/api/admin/carvertical` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/carvertical-auto.test.ts, ./components/admin/AdminCarVerticalAutoPanel.tsx |
| `/api/admin/cc-vin-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/cc-vin-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | lib test | ./public/userscripts/provin-vin-autofill.user.js, ./provin-vin-autofill.user.js |
| `/api/admin/change-history` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-change-history.test.ts, ./lib/admin-access-matrix.test.ts |
| `/api/admin/checkcar-import` | POST, GET | admin_middleware_plus_handler | jā | none_visible | lib test | ./public/userscripts/provin-vin-autofill.user.js, ./provin-vin-autofill.user.js |
| `/api/admin/client-links` | POST, PATCH | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminClientLinkButton.tsx, ./lib/staff-api-role-matrix.test.ts |
| `/api/admin/client-links/send-email` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminClientLinkButton.tsx |
| `/api/admin/client-report-link` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminClientReportLinkControl.tsx, ./lib/staff-api-role-matrix.test.ts |
| `/api/admin/company-verify` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./lib/b2b-company-verify-client.ts |
| `/api/admin/consultation-draft` | GET, POST, PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminConsultationDetailView.tsx, ./components/admin/ConsultationDetailWorkspace.tsx |
| `/api/admin/consultation-slot-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminConsultationSlotPhotos.tsx, ./components/admin/ConsultationDetailWorkspace.tsx |
| `/api/admin/contradiction-feedback` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/contradiction-feedback/weekly` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/copilot/feedback` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderCopilotPanel.tsx |
| `/api/admin/copilot/pdf-blob-upload` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./lib/admin-source-pdf-blob-client.ts |
| `/api/admin/copilot` | GET, DELETE, POST, PUT | admin_middleware_plus_handler | jā | light | route.test.ts | ./lib/admin-source-pdf-blob-client.ts, ./components/admin/AdminHistoryVendorPdfUpload.tsx |
| `/api/admin/copilot/vendor-pdf` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminHistoryVendorPdfUpload.tsx, ./lib/vendor-pdf-parse-core.ts |
| `/api/admin/csdd-tech-data` | POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./lib/dealer-check-csdd.test.ts, ./components/admin/AdminVinScanPageClient.tsx |
| `/api/admin/csp-reports` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/dealer-check/deliver` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./lib/dealer-check-delivery.ts |
| `/api/admin/dealer-check/pdf` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminDealerCheckPage.tsx, ./lib/dealer-check.test.ts |
| `/api/admin/dealer-check` | GET, POST, PATCH, DELETE | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./lib/dealer-check-delivery.ts |
| `/api/admin/dealer-check/server-pdf` | GET | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./lib/dealer-check-delivery.ts |
| `/api/admin/dealer-coverage-kb` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminDealerCoverageKbRow.tsx |
| `/api/admin/dealer-data/checkthisreg` | GET, POST | admin_middleware_plus_handler | jā | light | route.test.ts | ./components/admin/AdminCheckThisRegChip.tsx, ./components/admin/AdminCheckThisRegTask.tsx |
| `/api/admin/dealer-data/notify-email` | POST | admin_middleware_plus_handler | jā | light | route.test.ts | ./components/admin/AdminDealerRefundDialog.tsx, ./components/admin/AdminDealerSendDialog.tsx |
| `/api/admin/dealer-data/refund/preview` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminDealerRefundDialog.tsx |
| `/api/admin/dealer-data/refund` | GET, POST | admin_middleware_plus_handler | jā | light | route.test.ts | ./lib/dealer-refund-approval.test.ts, ./components/admin/AdminDealerRefundDialog.tsx |
| `/api/admin/dealer-data` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./lib/dealer-refund-approval.test.ts, ./components/admin/AdminDealerRefundDialog.tsx |
| `/api/admin/dealer-data/send-pdf` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | - |
| `/api/admin/dealer-data/shadow-feedback` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/useDealerDataJobControls.ts |
| `/api/admin/dealer-data/shadow-gate` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/useDealerDataJobControls.ts |
| `/api/admin/dealer-data/shadow-stats` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/dealer-forecast` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminDealerForecastRow.tsx |
| `/api/admin/dealer-photos/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./lib/dealer-photos-client.ts |
| `/api/admin/debug/persistence` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminPersistenceHealthBanner.tsx |
| `/api/admin/ecsdd/apply` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminEcsddAutoPanel.tsx |
| `/api/admin/ecsdd/paid/auto-send` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminCsddPaidReportButton.tsx |
| `/api/admin/ecsdd/paid/auto-status` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminCsddPaidReportButton.tsx |
| `/api/admin/ecsdd/paid/report` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/vin-scan-v4/VinScanV4Paid.tsx, ./components/admin/AdminCsddPaidReportButton.tsx |
| `/api/admin/ecsdd/paid/sms-link` | POST, GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/vin-scan-v4/VinScanV4Paid.tsx, ./components/admin/AdminCsddPaidReportButton.tsx |
| `/api/admin/ecsdd` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/vin-scan-v4/VinScanV4Paid.tsx, ./components/admin/AdminCsddPaidReportButton.tsx |
| `/api/admin/ecsdd/session` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminEcsddAutoPanel.tsx |
| `/api/admin/google-contacts/oauth/callback` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/google-contacts/oauth` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/google-sessions` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-google-login-flow.test.ts |
| `/api/admin/incident-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/incident-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./lib/dealer-photos.ts |
| `/api/admin/invoice/{sessionId}/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/invoice/{sessionId}` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderDetailView.tsx, ./lib/email/invoice-email-attachment.ts |
| `/api/admin/iriss-autoparks-v2/cela-bez-logistikas` | GET, POST | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2TransitFix.tsx |
| `/api/admin/iriss-autoparks-v2/cenu-lapa/{id}` | GET, PATCH | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2CenuLapa.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/iegade/{id}/faili/{fileId}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/iegade/{id}/faili` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/iegade/{id}` | GET, PATCH | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/iriss-autoparks-v2/izdevumi/{id}` | GET, PATCH | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx |
| `/api/admin/iriss-autoparks-v2/main-foto-atiestatit` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}/foto/kandidati/{dropboxId}` | GET | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}/foto/kandidati` | GET | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}/foto` | GET, POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}` | GET, PATCH | admin_middleware_plus_handler | jā | light | nē | ./lib/iriss-autoparks-v2-arrived-at.test.ts, ./components/admin/iriss-autoparks-v2/AutoparksV2TitlePhoto.tsx |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}/saite` | GET, POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/{id}/statuss` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati/bulk-import` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-autoparks-v2/pamatdati` | GET, POST | admin_middleware_plus_handler | jā | none_visible | lib test | ./lib/iriss-autoparks-v2-arrived-at.test.ts, ./components/admin/iriss-autoparks-v2/AutoparksV2TitlePhoto.tsx |
| `/api/admin/iriss-autoparks-v2/serviss/{id}/faili/{fileId}` | GET | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/serviss/{id}/rekini/{invoiceId}/ai` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/serviss/{id}` | GET, PATCH | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2ServisaLapa.tsx, ./components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx |
| `/api/admin/iriss-autoparks-v2/serviss/{id}/skenet` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-autoparks-v2/vesture/{id}` | GET | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2History.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/iriss-listings/damage-translate` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissListDrawer.tsx |
| `/api/admin/iriss-listings/dismiss` | PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx, ./components/admin/IrissOrderRoom.tsx |
| `/api/admin/iriss-listings/gone` | GET | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/IrissSludinajumiListClient.tsx, ./lib/iriss-sludinajumi-page-data.ts |
| `/api/admin/iriss-listings/login` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissListingsLoginPanel.tsx |
| `/api/admin/iriss-listings/marks` | GET, PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-listings/match-status` | PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx, ./components/admin/IrissScanEditor.tsx |
| `/api/admin/iriss-listings/order-ov` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-listings/photos-zip` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissListDrawer.tsx |
| `/api/admin/iriss-listings/reset` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-listings/search-costs` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-listings/session-health` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-listings/sync-now` | POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissSludinajumiListClient.tsx, ./lib/staff-roles.test.ts |
| `/api/admin/iriss-listings/vin-ocr` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./next.config.ts, ./hooks/useListingVinOcr.ts |
| `/api/admin/iriss-logistics/address-place` | POST | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-logistika/IrissAddressAutocomplete.tsx |
| `/api/admin/iriss-logistics/address-suggest` | POST | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-logistika/IrissAddressAutocomplete.tsx |
| `/api/admin/iriss-logistics/auction-sources/{id}` | PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaAuctionSourcesPanel.tsx |
| `/api/admin/iriss-logistics/auction-sources` | GET, PUT, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaAuctionSourcesPanel.tsx |
| `/api/admin/iriss-logistics/autoparks/{id}/bundle` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/autoparks/{id}/files` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/autoparks/{id}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx, ./components/admin/iriss-logistika/IrissLogistikaAutoparksLink.tsx |
| `/api/admin/iriss-logistics/autoparks/dropbox-migrate` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/autoparks/dropbox-sync` | POST | admin_middleware_plus_handler | jā | none_visible | nē | - |
| `/api/admin/iriss-logistics/autoparks/files/{fileId}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./lib/admin-access-matrix.test.ts, ./lib/iriss-logistika-cenu-noplude.test.ts |
| `/api/admin/iriss-logistics/autoparks` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/iriss-autoparks-v2/AutoparksV2Cela.tsx, ./components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx |
| `/api/admin/iriss-logistics/autoparks/sasaiste` | GET, POST | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/iriss-logistika/IrissLogistikaAutoparksLink.tsx |
| `/api/admin/iriss-logistics/cabinet-access` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissCabinetAccessPanel.tsx |
| `/api/admin/iriss-logistics/cabinet-prefs` | GET, PATCH | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/iriss-logistika/IrissLogistikaCabinet.tsx, ./lib/iriss-logistics-ui.test.ts |
| `/api/admin/iriss-logistics/cargo-plan` | GET, PUT, PATCH | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissMobileMenuHome.tsx, ./components/admin/iriss-logistika/IrissLogistikaClient.tsx |
| `/api/admin/iriss-logistics/directions` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaClient.tsx |
| `/api/admin/iriss-logistics/documents/{id}` | GET, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaCabinet.tsx, ./lib/staff-roles.test.ts |
| `/api/admin/iriss-logistics/driver-link` | POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx |
| `/api/admin/iriss-logistics/geocode` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaCabinet.tsx, ./components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx |
| `/api/admin/iriss-logistics/maps-config` | POST | admin_middleware_plus_handler | jā | none_visible | lib test | ./components/admin/iriss-logistika/IrissLogistikaMap.tsx, ./lib/staff-roles.test.ts |
| `/api/admin/iriss-logistics/maps-usage` | GET | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/IrissLogistikaMapsUsagePanel.tsx |
| `/api/admin/iriss-logistics/orders/{id}/cabinet` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/orders/{id}/documents` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/orders/{id}/pickup` | PATCH | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/orders/{id}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./lib/iriss-logistics-orders-hide-sums.test.ts, ./components/admin/iriss-logistika/IrissLogistikaCabinet.tsx |
| `/api/admin/iriss-logistics/orders/{id}/saite` | GET, POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/orders` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/iriss-logistics-orders-hide-sums.test.ts, ./components/admin/iriss-logistika/IrissLogistikaCabinet.tsx |
| `/api/admin/iriss-logistics/parse-listing` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx |
| `/api/admin/iriss-logistics/points` | GET, POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-logistics/route-templates/{id}` | PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx, ./components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx |
| `/api/admin/iriss-logistics/route-templates` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx, ./components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx |
| `/api/admin/iriss-logistics` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/iriss-logistics-orders-hide-sums.test.ts, ./components/admin/IrissMobileMenuHome.tsx |
| `/api/admin/iriss-marketplace/estimate` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissMarketplaceLoadPanel.tsx, ./lib/staff-roles.test.ts |
| `/api/admin/iriss-marketplace/load` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissMarketplaceLoadPanel.tsx |
| `/api/admin/iriss-marketplace/status` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissMarketplaceLoadPanel.tsx |
| `/api/admin/iriss-marketplace/usage` | GET | admin_middleware_plus_handler | jā | none_visible | lib test | ./lib/iriss-diapazoni-layout.test.ts, ./components/admin/IrissMarketplaceLoadPanel.tsx |
| `/api/admin/iriss-offer-seed/cars` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissOfferSourceSheet.tsx, ./lib/iriss-offer-routes-access.test.ts |
| `/api/admin/iriss-offer-seed/from-link` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissOfferSourceSheet.tsx, ./components/admin/IrissPasutijumsEditor.tsx |
| `/api/admin/iriss-offer-seed/photo` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/iriss-stock-photos.ts, ./lib/iriss-offer-routes-access.test.ts |
| `/api/admin/iriss-offer-seed` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/IrissOfferSourceSheet.tsx |
| `/api/admin/iriss-offer-seed/translate-damage` | POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissPasutijumsEditor.tsx, ./lib/iriss-lomu-simulacija.test.ts |
| `/api/admin/iriss-pasutijumi/{id}/client-links` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/dzintarzeme-tame` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/generated-document/{docId}` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/google-contact` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/offer/{offerId}/client-link` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/offer/{offerId}/photo/{attId}` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/offer/{offerId}/print` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/offers` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/print` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/read-listing` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/restore` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}/room-hits` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/{id}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./lib/iriss-pasutijumi-body.ts, ./lib/iriss-order-room-offer-thumb.test.ts |
| `/api/admin/iriss-pasutijumi/apraksti-translate` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOfferAprakstiTranslateButton.tsx |
| `/api/admin/iriss-pasutijumi/ecarstrade-links` | GET, POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pasutijumi/export` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminIrissOrdersExportButton.tsx |
| `/api/admin/iriss-pasutijumi/google-contacts-backfill` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/google-contacts-backfill.test.ts, ./components/admin/IrissGoogleContactsBackfillButton.tsx |
| `/api/admin/iriss-pasutijumi/list-order` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissPasutijumiListClient.tsx |
| `/api/admin/iriss-pasutijumi` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/iriss-pasutijumi-body.ts, ./lib/iriss-order-room-offer-thumb.test.ts |
| `/api/admin/iriss-pavadzimes/{id}/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-pavadzimes/{id}` | POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./lib/iriss-waybill-mobile-form.ts, ./components/admin/iriss-autoparks-v2/AutoparksV2Waybill.tsx |
| `/api/admin/iriss-pavadzimes` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/iriss-waybill-mobile-form.ts, ./components/admin/iriss-autoparks-v2/AutoparksV2Waybill.tsx |
| `/api/admin/iriss-pavadzimes/upload` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./lib/staff-roles.ts |
| `/api/admin/iriss-piedavajumi/{id}/foto/{n}` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-piedavajumi/{id}` | GET, PATCH, POST, DELETE | admin_middleware_plus_handler | jā | none_visible | nē | ./lib/iriss-audita-lemumi.test.tsx, ./lib/iriss-piedavajumi-sources.test.ts |
| `/api/admin/iriss-piedavajumi/cars` | GET | admin_middleware_plus_handler | jā | none_visible | lib test | ./components/admin/iriss-piedavajumi/PdImportPanel.tsx, ./lib/iriss-lomu-simulacija.test.ts |
| `/api/admin/iriss-piedavajumi` | GET, POST | admin_middleware_plus_handler | jā | none_visible | lib test | ./lib/iriss-audita-lemumi.test.tsx, ./components/admin/IrissSludinajumiListClient.tsx |
| `/api/admin/iriss-scan/{id}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissScanEditor.tsx, ./lib/iriss-scan-editor-save.ts |
| `/api/admin/iriss-scan/ecarstrade-links` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissScanEditor.tsx, ./components/admin/IrissScanListClient.tsx |
| `/api/admin/iriss-scan/list-order` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss-scan` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissSludinajumiListClient.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/iriss-settings` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissTameCommissionSettingsForm.tsx, ./components/admin/DzintarzemeTameSection.tsx |
| `/api/admin/iriss/autoparks/accepted-for-trade` | GET | admin_middleware_plus_handler | jā | none_visible | lib test | ./lib/admin-access-matrix.test.ts, ./lib/iriss-autoparks-accepted.ts |
| `/api/admin/iriss/logistika/points` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissLogisticsHomeClient.tsx, ./lib/middleware-admin-gate.test.ts |
| `/api/admin/iriss/logistika/print` | POST | admin_middleware_plus_handler | jā | none_visible | lib test | ./components/admin/iriss-logistika/IrissLogistikaClient.tsx, ./components/admin/IrissLogisticsHomeClient.tsx |
| `/api/admin/iriss/logistika/route` | POST | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/IrissLogisticsHomeClient.tsx |
| `/api/admin/iriss/logistika/totp` | POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/iriss-logistika/IrissLogistikaClient.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/iriss/logistika/trips` | GET | admin_middleware_plus_handler | jā | none_visible | nē | ./components/admin/IrissLogisticsHomeClient.tsx |
| `/api/admin/iriss/vpn` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/IrissVpnControl.tsx |
| `/api/admin/iriss/waybill-requests/{id}/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/iriss/waybill-requests/{id}` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissWaybillSavePdfButton.tsx, ./lib/iriss-waybill-create.test.ts |
| `/api/admin/iriss/waybill-requests` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/IrissWaybillSavePdfButton.tsx |
| `/api/admin/izmaksas` | GET, PATCH | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-costs.test.ts, ./components/admin/AdminCostsView.tsx |
| `/api/admin/izmaksas/thresholds` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-costs.test.ts |
| `/api/admin/kfzgutachten/list` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminKfzGutachtenPanel.tsx |
| `/api/admin/kfzgutachten/parse` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminKfzGutachtenPanel.tsx |
| `/api/admin/limits` | GET | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/IrissLimitsSidebarCard.tsx |
| `/api/admin/listing-analysis-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/listing-analysis-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminListingCoverPhoto.tsx |
| `/api/admin/listing-cover-from-photo` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/listing-peek-comment` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminListingPeekCommentComposer.tsx |
| `/api/admin/listing-peek-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminListingPeekPhotos.tsx |
| `/api/admin/listing-peeks/open-count` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/login/google/callback` | GET | admin_middleware_plus_handler | nē | none_visible | lib test | ./lib/admin-google-login-flow.test.ts, ./lib/admin-google-oidc.ts |
| `/api/admin/login/google` | GET | admin_middleware_plus_handler | nē | none_visible | lib test | ./app/admin/login/page.tsx, ./lib/admin-google-login-flow.test.ts |
| `/api/admin/login` | POST | admin_middleware_plus_handler | nē | light | lib test | ./lib/admin-access-matrix.test.ts, ./lib/staff-roles.ts |
| `/api/admin/logout` | POST | admin_middleware_plus_handler | nē | none_visible | lib test | ./components/admin/IrissMobileMenuHome.tsx, ./lib/admin-access-matrix.test.ts |
| `/api/admin/ltab/apply` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminLtabAutoPanel.tsx |
| `/api/admin/ltab/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminLtabAutoPanel.tsx |
| `/api/admin/ltab` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminLtabAutoPanel.tsx |
| `/api/admin/manual-orders/checkout` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminManualOrderPaymentPanel.tsx |
| `/api/admin/manual-orders` | POST, PATCH, DELETE | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminVinScanPageClient.tsx, ./components/admin/AdminAtraParbaudePage.tsx |
| `/api/admin/manual-orders/send` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminManualOrderPaymentPanel.tsx |
| `/api/admin/menu-layout` | GET, PUT | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/mobile/MenuGrid.tsx |
| `/api/admin/message-templates/{id}/history/{ts}/restore` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/message-templates/{id}/history/{ts}` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/message-templates/{id}/history` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/message-templates/{id}/reset` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/message-templates/{id}` | PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminMessageTemplatesPage.tsx, ./lib/admin-whatsapp-prefill-client.ts |
| `/api/admin/message-templates/{id}/test` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/message-templates` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminClientSendShell.tsx, ./components/admin/AdminMessageTemplatesPage.tsx |
| `/api/admin/message-templates/whatsapp-prefill` | GET | admin_middleware_plus_handler | jā | light | nē | ./lib/admin-whatsapp-prefill-client.ts |
| `/api/admin/notify-blob-upload` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./lib/admin-notify-upload-portfolio-client.ts, ./lib/admin-notify-report-ready-client.ts |
| `/api/admin/notify-report-ready` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/notify-report-ready-dealer-extra.test.ts, ./lib/admin-notify-upload-portfolio-client.ts |
| `/api/admin/order-client-marks` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminAuditSendDialog.test.tsx, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/order-draft/client-event` | POST | admin_middleware_plus_handler | jā | none_visible | route.test.ts | ./lib/admin-workspace-client-signal.ts |
| `/api/admin/order-draft/presence` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/useOrderPresence.ts |
| `/api/admin/order-draft` | GET, POST, PATCH | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminOrderDetailView.tsx |
| `/api/admin/order-draft/seed-from-stripe` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | - |
| `/api/admin/order-dropbox-sync` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderDropboxSync.tsx |
| `/api/admin/order-dropbox-upload` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderDropboxSync.tsx |
| `/api/admin/order-plate-vin-resolve` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderVinPlateResolutionBanner.tsx |
| `/api/admin/order-upsell/mark` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminOrderUpsellPanel.tsx |
| `/api/admin/order-upsell` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/OrderDetailWorkspace.tsx, ./lib/dealer-signals-translate-offer.test.ts |
| `/api/admin/order-upsell/send` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminOrderUpsellPanel.tsx |
| `/api/admin/order-vin-scan-photos` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./lib/carvertical-purchase.ts |
| `/api/admin/order-vin-scan` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminOrderVinScanCard.tsx |
| `/api/admin/orders/active-count` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/orders/export` | GET | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/AdminOrdersExportButton.tsx, ./scripts/dealer-coverage-refresh.ts |
| `/api/admin/orders/unread-ids` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/outvin/capabilities` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminOutvinDataSourcesCard.tsx |
| `/api/admin/outvin/history` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/outvin/purchase` | POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./lib/middleware-admin-gate.test.ts, ./lib/admin-api-gate.test.ts |
| `/api/admin/partner-client-report` | POST | admin_middleware_plus_handler | jā | light | route.test.ts | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminPartnerArchivePdfButton.tsx |
| `/api/admin/partner-leads/{id}` | PATCH | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminB2bPartnerLeadsList.tsx |
| `/api/admin/partners/{id}/embed` | PATCH | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/partners/{id}` | GET, PATCH, DELETE | admin_middleware_plus_handler | jā | light | nē | ./lib/b2b-partner-invite-api.test.ts, ./lib/admin-api-gate.test.ts |
| `/api/admin/partners/{id}/wallet` | GET, PATCH, POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/partners/invites` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/b2b-partner-invite-api.test.ts, ./lib/admin-api-gate.test.ts |
| `/api/admin/partners` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/b2b-partner-invite-api.test.ts, ./lib/middleware-admin-gate.test.ts |
| `/api/admin/partners/unseen-count` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/pkd-commission-invoice/{invoiceId}` | GET, PUT | admin_middleware_plus_handler | jā | light | nē | ./components/admin/PkdCommissionInvoiceTool.tsx, ./components/admin/CreatePkdInvoiceButton.tsx |
| `/api/admin/pkd-commission-invoice/create` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/CreatePkdInvoiceButton.tsx |
| `/api/admin/pkd-commission-invoice/pdf` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/PkdCommissionInvoiceTool.tsx |
| `/api/admin/prepare-draft` | POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/ai-eval/prompt-invariants.test.ts, ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/pro-today` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/ProMobileMenuHome.tsx |
| `/api/admin/push` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/AdminPushToggle.tsx |
| `/api/admin/quick-evals` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminQuickEvalDetail.tsx, ./components/admin/AdminQuickEvalAutoPanel.tsx |
| `/api/admin/report-pdf` | POST, GET | admin_middleware_plus_handler | jā | light | nē | ./next.config.ts, ./lib/notify-report-ready-handler.ts |
| `/api/admin/report-pdf/upload` | POST | admin_middleware_plus_handler | jā | light | nē | ./lib/report-pdf-client.ts |
| `/api/admin/report-preview` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/report-translate` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminDealerSignalsMenu.tsx, ./lib/client-report-translate-client.ts |
| `/api/admin/reports/ai-extract` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/reports/parse-pdf` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminCsddPdfUpload.tsx, ./components/admin/AdminAutoRecordsPdfUpload.tsx |
| `/api/admin/scrape-listing` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminTirgusSourceBlock.tsx |
| `/api/admin/search` | GET | admin_middleware_plus_handler | jā | light | nē | ./lib/checkcar-import-server.ts, ./components/admin/AdminGlobalSearch.tsx |
| `/api/admin/source-block-photo/pdf-batch` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/source-block-photo` | GET, POST, DELETE | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminSourceBlockPhotos.tsx |
| `/api/admin/sources/asv` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminAsvIngestBar.tsx |
| `/api/admin/sources/joj` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminJojIngestBar.tsx |
| `/api/admin/sources/oneautoapi` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminOneautoIngestBar.tsx |
| `/api/admin/sources/speckr` | POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminAtraParbaudePage.tsx, ./components/admin/AdminSpeckrCompactBar.tsx |
| `/api/admin/sources/thecarapi/photo` | GET | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminAuctionArchiveView.tsx, ./components/admin/AdminThecarapiRecords.tsx |
| `/api/admin/sources/thecarapi` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/AdminAuctionArchiveClient.tsx, ./lib/vin-scan/thecarapi-route.test.ts |
| `/api/admin/staff/accept-invite` | GET, POST | admin_middleware_plus_handler | nē | light | lib test | ./lib/admin-access-matrix.test.ts, ./lib/staff-roles.ts |
| `/api/admin/staff/users/{id}` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/IrissStaffUsersClient.tsx |
| `/api/admin/staff/users` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./components/admin/IrissStaffUsersClient.tsx, ./lib/admin-api-gate.test.ts |
| `/api/admin/traficom/apply` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminTraficomFiAutoPanel.tsx |
| `/api/admin/traficom/pdf` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminTraficomFiAutoPanel.tsx |
| `/api/admin/traficom` | GET, POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminTraficomBrowserCodeForm.tsx, ./components/admin/AdminTraficomFiAutoPanel.tsx |
| `/api/admin/traficom/session` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminTraficomBrowserCodeForm.tsx, ./components/admin/AdminTraficomFiAutoPanel.tsx |
| `/api/admin/unpaid-orders/{sessionId}/hide` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/unpaid-orders/{sessionId}/preview` | GET | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/unpaid-orders/{sessionId}/remind` | POST | admin_middleware_plus_handler | jā | light | nē | - |
| `/api/admin/unpaid-orders` | GET | admin_middleware_plus_handler | jā | light | nē | ./components/admin/AdminUnpaidOrdersPanel.tsx, ./components/admin/AdminOrdersViewSwitch.tsx |
| `/api/admin/vendor-archive-photos/move` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx |
| `/api/admin/vendor-archive-photos` | POST | admin_middleware_plus_handler | jā | light | nē | ./components/admin/OrderDetailWorkspace.tsx, ./components/admin/AdminVendorArchivePhotosButton.tsx |
| `/api/admin/vin-history` | GET, POST | admin_middleware_plus_handler | jā | light | lib test | ./lib/admin-access-matrix.test.ts, ./components/admin/AdminOrderVinHistoryPanel.tsx |
| `/api/admin/vin-memory-archive` | GET, DELETE, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/AdminAuctionArchiveClient.tsx, ./lib/vin-memory-auction.test.ts |
| `/api/admin/vin-memory` | GET | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/AdminVinMemoryPanel.tsx, ./components/admin/AdminAuctionArchiveClient.tsx |
| `/api/admin/vin-scan/camera-ocr` | POST | admin_middleware_plus_handler | jā | light | lib test | ./next.config.ts, ./lib/vin-scan/camera-frame.test.ts |
| `/api/admin/vin-scan/history` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/AdminVinScanPageClient.tsx, ./components/admin/AdminAtraParbaudePage.tsx |
| `/api/admin/vin-scan` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./next.config.ts, ./components/admin/AdminVinScanPageClient.tsx |
| `/api/admin/vin-scan/smartid` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/vin-scan-v4/useVinScanSmartId.ts, ./lib/vin-scan/ltab-csdd-context.ts |
| `/api/admin/vin-scan/traficom` | GET, POST | admin_middleware_plus_handler | jā | zod/partial | nē | ./components/admin/vin-scan-v4/useVinScanTraficom.ts |
| `/api/admin/vin-sources/fetch` | POST | admin_middleware_plus_handler | jā | zod/partial | lib test | ./components/admin/AdminVinRegistrySourceBlock.tsx, ./lib/admin-vin-urls.ts |
| `/api/ai/analyze` | POST | public_other | jā | light | lib test | ./lib/admin-api-auth-guard.test.ts |
| `/api/atskaite/{token}` | GET | public_other | nē | none_visible | nē | ./next.config.ts, ./lib/client-report-link.test.ts |
| `/api/autodna/relay-callback` | POST | public_other | nē | none_visible | nē | - |
| `/api/b2b-demo/auction-sessions` | GET, POST, DELETE | b2b_demo | nē | light | nē | ./components/b2b-demo/B2bDemoAuctionStub.tsx |
| `/api/b2b-demo/bootstrap` | POST | b2b_demo | nē | zod/partial | nē | ./components/b2b-demo/B2bDemoLoginForm.tsx |
| `/api/b2b-demo/login` | POST | b2b_demo | nē | light | lib test | ./lib/middleware-admin-gate.test.ts, ./components/b2b-demo/B2bDemoLoginForm.tsx |
| `/api/b2b-demo/logout` | POST | b2b_demo | nē | none_visible | nē | ./components/b2b-demo/B2bDemoShell.tsx |
| `/api/b2b-demo/me` | GET | b2b_demo | nē | none_visible | nē | - |
| `/api/b2b-demo/orders/{id}/history` | GET, POST | b2b_demo | nē | light | nē | - |
| `/api/b2b-demo/orders/{id}/offer/{offerId}/pdf` | GET | b2b_demo | nē | light | nē | - |
| `/api/b2b-demo/orders/{id}/pdf` | GET | b2b_demo | nē | light | nē | - |
| `/api/b2b-demo/orders/{id}` | GET, PATCH, DELETE | b2b_demo | nē | light | nē | ./lib/admin-change-history.test.ts, ./components/b2b-demo/B2bDemoOrdersClient.tsx |
| `/api/b2b-demo/orders` | GET, POST | b2b_demo | nē | light | lib test | ./lib/admin-change-history.test.ts, ./components/b2b-demo/B2bDemoOrdersClient.tsx |
| `/api/b2b-demo/settings` | GET, PATCH | b2b_demo | nē | light | lib test | ./components/b2b-demo/B2bDemoSettingsForm.tsx, ./lib/b2b-demo-host.test.ts |
| `/api/b2b-demo/users` | GET, POST | b2b_demo | nē | light | nē | ./components/b2b-demo/B2bDemoUsersPanel.tsx |
| `/api/blog-comments` | GET, POST | public_other | nē | light | nē | ./components/blog/BlogComments.tsx |
| `/api/blog-views` | POST, GET | public_other | nē | light | nē | ./components/blog/BlogViewTracker.tsx |
| `/api/business-link/checkout` | POST | public_checkout | nē | light | lib test | ./components/business-link/BusinessPartnerLinkPage.tsx, ./components/business-link/BusinessLinkForm.tsx |
| `/api/carfax/pdf-inbox` | POST | public_other | nē | light | nē | ./components/admin/AdminCarfaxSourceBlock.tsx, ./lib/carfax-inbox.ts |
| `/api/carvertical/login-code` | POST | public_other | nē | light | lib test | ./lib/carvertical-auto.ts, ./lib/carvertical-email-code.test.ts |
| `/api/carvertical/relay-callback` | POST | public_other | nē | none_visible | nē | - |
| `/api/checkout/mini-csdd` | POST | public_checkout | nē | light | nē | ./components/pricing/ProvinPricingHero.tsx |
| `/api/checkout/partner` | GET, POST | public_checkout | nē | light | lib test | ./lib/b2b-wallet-bulk.test.ts, ./lib/stripe-checkout-metadata.test.ts |
| `/api/checkout/partner/topup` | POST | public_checkout | nē | light | lib test | ./lib/stripe-checkout-metadata.test.ts, ./lib/email/client-lang-signature.test.ts |
| `/api/checkout` | GET, POST | public_checkout | nē | zod/partial | lib test | ./components/home/ProvinSelectSection.tsx, ./components/pricing/ProvinPricingHero.tsx |
| `/api/checkout/test-pricing` | POST | public_checkout | nē | zod/partial | lib test | ./components/pricing/ProvinPricingHero.tsx, ./lib/stripe-checkout-metadata.test.ts |
| `/api/checkout/upsell` | POST | public_checkout | nē | light | nē | ./components/OrderUpsellPayButton.tsx |
| `/api/client-link/checkout` | POST | public_checkout | nē | light | lib test | ./components/client-link/ClientLinkForm.tsx, ./lib/stripe-checkout-metadata.test.ts |
| `/api/cron/admin-audit-sla-warning` | GET | cron | jā | light | lib test | ./lib/admin-audit-deadline.test.ts |
| `/api/cron/admin-drafts-daily-backup` | GET | cron | jā | light | lib test | ./lib/admin-drafts-daily-backup.test.ts |
| `/api/cron/auction-archive-remind` | GET | cron | jā | light | nē | - |
| `/api/cron/business-poga-digest` | GET | cron | jā | light | nē | - |
| `/api/cron/contradiction-dismissed-digest` | GET | cron | jā | light | nē | - |
| `/api/cron/contradiction-feedback-weekly` | GET | cron | jā | light | nē | - |
| `/api/cron/csdd-paid-auto` | GET | cron | jā | light | nē | - |
| `/api/cron/dealer-coverage-refresh` | GET | cron | jā | light | nē | ./lib/dealer-coverage-kb.ts, ./scripts/dealer-coverage-refresh.ts |
| `/api/cron/dealer-data-sweep` | GET | cron | jā | light | lib test | ./lib/dealer-refund-approval.test.ts, ./lib/carvertical-purchase.ts |
| `/api/cron/iriss-autoparks-registrs` | GET | cron | jā | light | nē | - |
| `/api/cron/iriss-listings-daily-sync` | GET | cron | nē | light | lib test | ./lib/iriss-listings-schedule.test.ts |
| `/api/cron/iriss-marketplace-auto` | GET | cron | nē | light | lib test | ./lib/marketplace/auto-load.test.ts |
| `/api/cron/iriss-marketplace-ttl` | GET | cron | nē | light | nē | - |
| `/api/cron/iriss-offer-deadlines` | GET | cron | jā | light | nē | - |
| `/api/cron/iriss-waybill-reminders` | GET | cron | jā | light | nē | - |
| `/api/cron/izmaksas-snapshots` | GET | cron | nē | light | lib test | ./lib/admin-costs.test.ts |
| `/api/cron/morning-summary` | GET | cron | jā | light | lib test | ./lib/middleware-admin-gate.test.ts, ./lib/admin-morning-summary-email.test.ts |
| `/api/cron/order-auto-intake` | POST | cron | jā | light | lib test | ./lib/order-auto-intake.ts, ./lib/order-auto-intake-core.test.ts |
| `/api/cron/order-listing-history-retry` | POST | cron | nē | light | nē | ./lib/order-listing-history-retry.ts |
| `/api/cron/quick-eval-cleanup` | GET | cron | jā | light | nē | - |
| `/api/cron/review-ask` | GET | cron | jā | light | nē | - |
| `/api/cron/termini-atgadinajumi` | GET | cron | jā | light | lib test | ./lib/termini/kalendars.test.ts |
| `/api/cron/unpaid-orders-remind` | GET | cron | jā | light | lib test | ./lib/admin-unpaid-remind-cron.test.ts |
| `/api/cron/vin-memory-auction-ingest` | GET | cron | jā | light | nē | - |
| `/api/cron/vin-memory-lot-vins` | GET | cron | jā | light | nē | - |
| `/api/cron/vin-memory-sync` | GET | cron | jā | light | nē | - |
| `/api/cron/vin-model-learn` | GET | cron | jā | light | nē | - |
| `/api/cron/vin-scan-canary` | GET | cron | jā | light | nē | - |
| `/api/csp-report` | POST | public_other | nē | none_visible | lib test | ./lib/csp.ts, ./lib/csp.test.ts |
| `/api/ctr/ingest` | POST | public_other | nē | light | route.test.ts | ./lib/checkthisreg-ingest-logic.ts |
| `/api/ecsdd/paid-sms` | GET, POST | public_other | nē | light | nē | - |
| `/api/ecsdd/pdf-inbox` | POST | public_other | nē | light | nē | ./lib/csdd-pdf-inbox-logic.ts |
| `/api/ecsdd/relay-callback` | POST | public_other | nē | none_visible | lib test | ./lib/ecsdd-auto.test.ts |
| `/api/invoice/download` | GET | public_other | nē | light | lib test | ./lib/invoice-download-unauthorized.test.ts, ./lib/email/email-intent-buttons.test.ts |
| `/api/iriss-offer-link/respond` | POST | public_other | nē | none_visible | lib test | ./components/iriss-offer-public/IrissOfferPublicActions.tsx, ./lib/iriss-offer-client-link.test.ts |
| `/api/iriss-piedavajums/respond` | POST | public_other | nē | none_visible | lib test | ./components/iriss-piedavajumi/PdClientActions.tsx, ./lib/iriss-piedavajumi-respond-route.test.ts |
| `/api/iriss/aivars/ttr` | GET, POST | iriss | nē | light | nē | - |
| `/api/iriss/aivars/waybill-plates` | GET, POST | iriss | nē | light | nē | ./lib/iriss-waybill-csdd-plates.ts |
| `/api/iriss/aivars/waybill-requests/{id}/claim` | POST | iriss | nē | light | nē | - |
| `/api/iriss/aivars/waybill-requests/{id}/events` | POST | iriss | nē | light | nē | - |
| `/api/iriss/aivars/waybill-requests/{id}/release` | POST | iriss | nē | light | nē | - |
| `/api/iriss/aivars/waybill-requests/{id}/result` | POST | iriss | nē | light | nē | - |
| `/api/iriss/aivars/waybill-requests/{id}` | GET | iriss | nē | light | nē | ./lib/iriss-waybill-requests.ts, ./lib/iriss-waybill-aivars-handoff.test.ts |
| `/api/iriss/aivars/waybill-requests/{id}/status` |  | iriss | nē | none_visible | nē | - |
| `/api/iriss/aivars/waybill-requests` | GET | iriss | nē | light | lib test | ./lib/iriss-waybill-requests.ts, ./lib/iriss-waybill-aivars-handoff.test.ts |
| `/api/iriss/csdd-registrs` | POST | iriss | nē | none_visible | nē | ./lib/iriss-autoparks-registry-dropbox.ts, ./lib/iriss-csdd-registrs-token.ts |
| `/api/iriss/logistics/cars` | POST | iriss | jā | light | lib test | ./lib/iriss-logistics-car-upsert.ts, ./lib/iriss-logistics-ui.test.ts |
| `/api/iriss/logistics/documents` | POST | iriss | jā | light | lib test | ./lib/iriss-logistics-car-upsert.ts, ./lib/iriss-logistics-ui.test.ts |
| `/api/iriss/pavadzimes/sync` | POST | iriss | jā | light | nē | - |
| `/api/izvele/{token}/foto/{n}` | GET | public_other | nē | none_visible | nē | - |
| `/api/izvele/{token}` | POST, GET | public_other | nē | none_visible | nē | ./next.config.ts, ./components/auction-archive-choice/AuctionArchiveChoicePage.test.tsx |
| `/api/listing-peek` | POST | public_other | jā | zod/partial | nē | ./components/home/HomeRiskAuditGuide.tsx, ./lib/carvertical-purchase.ts |
| `/api/ltab/relay-callback` | POST | public_other | nē | none_visible | nē | - |
| `/api/operator-order` | GET, POST | public_other | jā | zod/partial | nē | ./components/OrderForm.tsx, ./lib/carvertical-purchase.ts |
| `/api/partner/archive` | GET | partner | nē | light | nē | ./components/b2b/B2bPartnerArchive.tsx |
| `/api/partner/business-poga` | GET | partner | nē | light | nē | ./components/b2b/B2bPartnerBusinessPoga.tsx |
| `/api/partner/credits` | GET | partner | nē | light | nē | ./components/b2b/B2bPartnerHome.tsx |
| `/api/partner/invoice/{sessionId}` | GET | partner | nē | light | nē | ./lib/b2b-topup-invoice.test.ts, ./lib/b2b-partner-archive-rows.test.ts |
| `/api/partner/lead` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerQuoteDialog.tsx |
| `/api/partner/login` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerLogin.tsx |
| `/api/partner/me/email` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerRequisites.tsx |
| `/api/partner/me/password` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerRequisites.tsx |
| `/api/partner/me` | GET, PATCH | partner | nē | light | nē | ./components/b2b/B2bPartnerRequisites.tsx, ./components/b2b/B2bPartnerHome.tsx |
| `/api/partner/orders/bulk-check` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerBulkVin.tsx, ./app/[locale]/dev/b2b-bulk-vin/BulkVinPreviewDriver.tsx |
| `/api/partner/orders/bulk` | POST | partner | nē | zod/partial | nē | ./components/b2b/B2bPartnerBulkVin.tsx, ./app/[locale]/dev/b2b-bulk-vin/BulkVinPreviewDriver.tsx |
| `/api/partner/orders` | POST | partner | nē | zod/partial | nē | ./lib/carvertical-purchase.ts, ./components/b2b/B2bPartnerBulkVin.tsx |
| `/api/partner/password/forgot` | POST | partner | nē | none_visible | nē | ./components/b2b/B2bPartnerLogin.tsx |
| `/api/partner/password/reset` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerResetPassword.tsx |
| `/api/partner/register` | POST | partner | nē | light | lib test | ./lib/b2b-partner-invite-api.test.ts, ./components/b2b/B2bPartnerInviteRegister.tsx |
| `/api/partner/report/{sessionId}` | GET | partner | nē | light | nē | ./lib/b2b-partner-archive-search.test.ts, ./lib/b2b-partner-bulk-vin.test.ts |
| `/api/partner/session` | POST, DELETE | partner | nē | light | nē | ./components/b2b/B2bPartnerAccountShell.tsx |
| `/api/partner/verify/resend` | POST | partner | nē | none_visible | nē | ./components/b2b/B2bPartnerInviteRegister.tsx, ./components/b2b/B2bPartnerLogin.tsx |
| `/api/partner/verify` | POST | partner | nē | light | nē | ./components/b2b/B2bPartnerInviteRegister.tsx, ./components/b2b/B2bPartnerVerifyEmail.tsx |
| `/api/partner/wallet/bulk` | POST | partner | nē | zod/partial | lib test | ./lib/b2b-wallet-bulk.test.ts, ./components/b2b/B2bPartnerBulkVin.tsx |
| `/api/partner/wallet/purchase` | POST | partner | nē | zod/partial | lib test | ./lib/b2b-wallet-visibility-api.test.ts, ./components/b2b/B2bPartnerWalletHome.tsx |
| `/api/partner/wallet/raw/{orderId}` | GET | partner | nē | light | nē | ./components/b2b/B2bPartnerRawData.tsx |
| `/api/partner/wallet` | GET | partner | nē | light | lib test | ./lib/b2b-wallet-visibility-api.test.ts, ./lib/b2b-wallet-bulk.test.ts |
| `/api/provin-select-consultation` | POST | public_other | nē | zod/partial | nē | - |
| `/api/sample-report-click` | POST, GET | public_other | nē | light | nē | ./lib/sample-report-click-client.ts |
| `/api/traficom/relay-callback` | POST | public_other | nē | none_visible | nē | - |
| `/api/vin-dekoders/event` | POST | public_other | nē | none_visible | nē | ./components/vin-decoder/VinDecoderTool.tsx |
| `/api/vin-dekoders` | GET | public_other | nē | light | lib test | ./components/vin-decoder/VinDecoderTool.tsx, ./lib/vin-dekoders-route.test.ts |
| `/api/webhooks/dropbox-pavadzimes` | GET, POST | webhook | nē | light | nē | - |
| `/api/webhooks/stripe` | GET, POST | webhook | nē | zod/partial | lib test | ./next.config.ts, ./lib/dealer-refund-approval.test.ts |

## Dokumentācijas salāgošana (bez parāda ID)

- `docs/autoparks-csdd-integracija.md:43` apraksta `/api/iriss/pavadzimes/sync` ar `x-sync-secret`; atbilst `app/api/iriss/pavadzimes/sync/route.ts`.
- `docs/training-panel-v2.md:4` norāda `app/api/admin/audit-knowledge/route.ts`; fails eksistē (POST, admin middleware).

## Atradumi

### API-001

- **Statuss:** atvērts (1. solis)
- **Fails:rinda:** `app/api/**/route.ts:1`
- **Tips:** test_gap
- **Risks:** 432 maršrutu katalogā tikai 7 ar blakus esošu route.test.ts; lielākajai daļai nav tieša API testa.
- **Ieteikums:** Pakāpeniski pievienot uzvedības testus kritiskajiem ceļiem (checkout, webhooks, partner, cron).

### API-002

- **Statuss:** atvērts
- **Fails:rinda:** `lib/**/*.test.ts:1`
- **Tips:** test_partial
- **Risks:** Aptuveni 130 maršruti ir nosegti netieši (lib testi importē handlerus); pārējie ~302 nav dokumentēti testu kartē.
- **Ieteikums:** Uzturēt api-catalogue un piesaistīt testus maršruta ceļam, nevis tikai lib modulim.

### API-003

- **Statuss:** daļēji salabots (2. solis) - `authorizeMorningSummaryCron` un `lib/iriss-listings-cron-gate.ts` izmanto `cronSecretGate`; pārējie cron helperi vēl atsevišķi
- **Fails:rinda:** `app/api/cron/morning-summary/route.ts:27`
- **Tips:** auth_inconsistent
- **Risks:** Cron maršruti lieto dažādus vārtus (cronSecretGate, authorizeMorningSummaryCron, orderAutoIntakeRouteGate u.c.), ne vienotu lib/cron-bearer.ts API.
- **Ieteikums:** Dokumentēt karti cron auth helperos vai pakāpeniski vienot uz cronSecretGate + specifiskiem papildu nosacījumiem.

### API-004

- **Statuss:** atvērts - lēmums Claude/Nils
- **Fails:rinda:** `middleware.ts:361`
- **Tips:** auth_zone
- **Risks:** /api/iriss/* nav middleware admin vārtos; autentifikācija tikai handlerī (upload token, x-sync-secret, u.c.).
- **Ieteikums:** Pārskatīt, vai visi /api/iriss maršruti ir aizsargāti; saglabāt atsevišķu zonu vai saskaņot ar admin vārtiem.
- **Lēmums:** lēmums Claude/Nils

### API-005

- **Statuss:** atvērts - lēmums Claude/Nils
- **Fails:rinda:** `app/api/iriss-piedavajums/respond/route.ts:30`
- **Tips:** duplicate
- **Risks:** Divi klienta PD atbildes ceļi: /api/iriss-piedavajums/respond un /api/iriss-offer-link/respond (citas PD ģenerācijas).
- **Ieteikums:** Dokumentēt migrāciju vai apvienot, ja vecā formā vairs netiek lietota.
- **Lēmums:** lēmums Claude/Nils

### API-006

- **Statuss:** atvērts
- **Fails:rinda:** `app/api/checkout/test-pricing/route.ts:1`
- **Tips:** public_surface
- **Risks:** Publisks Stripe checkout variants; guardTestPricingCheckout ierobežo plānus un sourcePage.
- **Ieteikums:** Pārliecināties, ka paslēptie plāni nekad nav sasniedzami; uzturēt lib/test-pricing-checkout-guard testus.

### API-007

- **Statuss:** atvērts
- **Fails:rinda:** `app/api/listing-peek/route.ts:37`
- **Tips:** public_surface
- **Risks:** Publisks POST bez sesijas; rate limit un ātrā vērtējuma automātika (maxDuration 300).
- **Ieteikums:** Monitorēt ļaunprātīgu slodzi; admin izņēmumiem prasa aktīvu admin sesiju.

### API-008

- **Statuss:** atvērts - lēmums Claude/Nils
- **Fails:rinda:** `app/api/operator-order/route.ts:14`
- **Tips:** auth_shared_secret
- **Risks:** Operatora pasūtījumu API ar operatorKey ķermenī + rate limit; nav lapas sesijas.
- **Ieteikums:** Rotēt operator atslēgu production; nepublicēt endpoint dokumentācijā.
- **Lēmums:** lēmums Claude/Nils

### API-009

- **Statuss:** atvērts - lēmums Claude/Nils
- **Fails:rinda:** `app/api/iriss-offer-link/respond/route.ts:23`
- **Tips:** error_shape
- **Risks:** Klienta saites API maskē ar 404 { ok: false } bez error koda; citur { error: string }.
- **Ieteikums:** Apzināti saglabāt security-through-obscurity vai vienot ar citiem publiskajiem token ceļiem.
- **Lēmums:** lēmums Claude/Nils

### API-010

- **Statuss:** salabots (2. solis) - `invalid_json` / `invalid_tenant_id` b2b-demo tenant API
- **Fails:rinda:** `app/api/admin/b2b-demo/tenants/route.ts:30`
- **Tips:** error_shape
- **Risks:** Daļa admin API atgriež LV tekstu error laukā (Nederīgs JSON), citur mašīnrakstāmi kodi.
- **Ieteikums:** Vienot kļūdu kodus klientam redzamajos JSON (admin UI var tulkot).

### API-011

- **Statuss:** salabots (2. solis) - dokumentēts izņēmums route komentārā; tests pret `isAdminApiSessionExemptPath`
- **Fails:rinda:** `app/api/admin/logout/route.ts:9`
- **Tips:** middleware_only
- **Risks:** POST logout paļaujas uz middleware admin sesiju, handlerī nav require* (apzināts izņēmums).
- **Ieteikums:** Paturēt kā login/logout exempt; dokumentēt admin-api-gate izņēmumu sarakstā.

### API-012

- **Statuss:** atvērts - lēmums Claude/Nils (vercel.json)
- **Fails:rinda:** `app/api/cron/order-listing-history-retry/route.ts:1`
- **Tips:** cron_schedule
- **Risks:** Maršruts eksistē un tiek izsaukts fona HTTP no lib/order-listing-history-retry, bet nav vercel.json crons sarakstā.
- **Ieteikums:** Apstiprināt, ka tikai iekšējais dispatch ir paredzēts; noņemt cron prefiksu vai dokumentēt.
- **Lēmums:** lēmums Claude/Nils

### API-013

- **Statuss:** atvērts - lēmums Claude/Nils (vercel.json)
- **Fails:rinda:** `app/api/cron/contradiction-dismissed-digest/route.ts:1`
- **Tips:** cron_schedule
- **Risks:** Cron route ir kodsā; vercel.json crons to nemin (nedēļas digest var būt neplānots).
- **Ieteikums:** Pievienot Vercel cron vai dzēst mirušu maršrutu.
- **Lēmums:** lēmums Claude/Nils

### API-014

- **Statuss:** atvērts - lēmums Claude/Nils (vercel.json / iekšējais dispatch)
- **Fails:rinda:** `app/api/cron/order-auto-intake/route.ts:1`
- **Tips:** cron_schedule
- **Risks:** Nav vercel.json cron ieraksta; galvenokārt izsauc stripe webhook / startOrderAutoIntake HTTP.
- **Ieteikums:** Nosaukt par /api/internal/... vai atstāt cron tikai nosaukuma konvencijai - dokumentēt.
- **Lēmums:** lēmums Claude/Nils

### API-015

- **Statuss:** salabots (2. solis) - GET `{ error: "method_not_allowed" }`; POST/Webhook loģika nemainīta
- **Fails:rinda:** `app/api/webhooks/stripe/route.ts:1`
- **Tips:** webhook
- **Risks:** Stripe webhook + GET health; autentifikācija caur Stripe parakstu / konfigurāciju (nav admin sesijas).
- **Ieteikums:** Pārbaudīt, ka GET nav sensitīvs production; uzturēt lib testus webhook plūsmai.

### API-016

- **Statuss:** salabots (2. solis) - auth tests (`verifyCarverticalRelayToken`); kopīgs helperis vēl atvērts
- **Fails:rinda:** `app/api/carvertical/relay-callback/route.ts:1`
- **Tips:** relay_pattern
- **Risks:** Vairāki *relay-callback maršruti ar līdzīgu relay noslēpumu modeli, bet atsevišķi faili.
- **Ieteikums:** Izvērtēt kopīgu helperi un vienotu kļūdu formu; testēt katru integrāciju atsevišķi.

### API-017

- **Statuss:** salabots (2. solis) - skenējums apstiprina `resolveActiveB2bPartner` visos aizsargātajos partner route
- **Fails:rinda:** `middleware.ts:147`
- **Tips:** partner_auth
- **Risks:** /api/partner/* saņem CSRF Origin pārbaudi middleware, sesija - requireB2bPartnerApi route līmenī.
- **Ieteikums:** Pārbaudīt, ka visi partner mutating route izmanto sesiju; dokumentēt divslāņu modeli.

### API-018

- **Statuss:** salabots (2. solis) - OAuth plūsmas komentārs + `google_contacts_not_configured`
- **Fails:rinda:** `app/api/admin/google-contacts/oauth/route.ts:1`
- **Tips:** possibly_unused
- **Risks:** Statisks kodā references meklētājs nerāda izsaukumus (OAuth callback plūsma var būt tikai pārlūkā).
- **Ieteikums:** Atstāt; pievienot komentāru route augšā par OAuth redirect plūsmu.

### API-019

- **Statuss:** atvērts - lēmums Claude/Nils (lietots caur `scripts/list-affected-client-reports`, nav UI fetch)
- **Fails:rinda:** `app/api/admin/affected-client-reports/route.ts:1`
- **Tips:** possibly_unused
- **Risks:** Nav tieša /api/... stringa kodā ārpus route (iespējams izsauc tikai admin UI ar dinamisku URL).
- **Ieteikums:** Pārbaudīt admin komponentē fetch; ja neizmantots - noņemt.
- **Lēmums:** lēmums Claude/Nils

### API-020

- **Statuss:** salabots (2. solis) - GET `method_not_allowed`; POST tests ar mock store
- **Fails:rinda:** `app/api/ad-visit/route.ts:1`
- **Tips:** no_handler_gate_detected
- **Risks:** Publisks ad-visit POST/GET tikai ar rateLimit; nav autentifikācijas (paredzēts tracking).
- **Ieteikums:** Pārliecināties par PII minimizāciju un rate limit parametriem.

### API-021

- **Statuss:** atvērts - lēmums Claude/Nils
- **Fails:rinda:** `app/api/b2b-demo/login/route.ts:1`
- **Tips:** b2b_demo
- **Risks:** Atsevišķa demo autentifikācija ārpus /api/partner un /api/admin.
- **Ieteikums:** Nesajaukt ar production partner API; ierobežot demo.provin.lv origin.
- **Lēmums:** lēmums Claude/Nils

### API-022

- **Statuss:** atvērts (dokumentācija / token rotācija)
- **Fails:rinda:** `app/api/iriss/logistics/cars/route.ts:29`
- **Tips:** iriss_logistics_dup
- **Risks:** Loģistikas dati pieejami gan /api/admin/iriss-logistics/* (admin+staff), gan /api/iriss/logistics/* (upload token).
- **Ieteikums:** Dokumentēt divus kanālus (admin UI vs relay/upload); pārbaudīt token rotāciju.
