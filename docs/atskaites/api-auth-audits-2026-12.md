# API autentifikācijas audits (2026-12)

Statiska koda pārbaude un middleware konteksts. Nav penetrācijas testa. Caurumus šajā zarā nelabo.

## Kopsavilkums

| Metrika | Skaitlis |
|---------|----------|
| Kopā route.ts | 432 |
| /api/admin | 319 |
| /api/iriss | 13 |
| /api/b2b* | 12 |
| /api/partner | 25 |
| /api/cron | 28 |
| Admin login/logout/invite (bez handler helper) | 5 |
| Piezīmes != OK | 9 |
| P1 (IRISS/staff loma) | 5 (3 IRISS + 2 staff) |

### Arhitektūra

- `/api/admin/*`: `middleware.ts` izsauc `decideAdminApiGate` (sesija + staff sadaļu matrica `decideAdminApiAccess`). Daudzi handleri papildus izsauc `getAdminSession` vai `require*Api`.
- `/api/partner/*`: partnera sesija handlerī; mutating pieprasījumiem middleware CSRF Origin.
- `/api/iriss/*`: galvenokārt Bearer tokeni (Aivars, CSDD reģistrs), ne admin UI sesija.
- `/api/cron/*`: `cronSecretGate` (Vercel cron Authorization).

## Prioritātes (nav labots kodā)

| Prioritāte | Problēma | Piemērs |
|------------|----------|---------|
| P1 | IRISS API prefiks, bet handlerī `getAdminSession` (staff ar sadaļu middleware atļauj, handler atsaka) | `vin-scan/smartid`, `vin-scan/traficom`, `iriss-logistics/cabinet-access` |
| P1 | Staff lietotāju API bez `requireAdminOnlyApi` (pašlaik staff middleware bloķē) | `admin/staff/users` |
| P2 | PRO admin ar `getAdminSession` (efektīvi tikai env admin; staff neiet caur handler) | skat. tabulu |
| P2 | Auth pēc `req.json()` / lasīšanas | reti; skat. tabulu |
| P3 | Publisks logout / demo bootstrap | `partner/session` DELETE, `b2b-demo/logout`, `b2b-demo/bootstrap` |
| Info | Middleware jau segmentē staff (`decideAdminApiAccess`) | `lib/admin-access-matrix.test.ts` |
| Info | Cron ar `authorize*Cron` / `isAuthorized` (ne vienmēr `cronSecretGate`) | skat. `/api/cron` tabulā |

Publiskie checkout un token ceļi: checkout, atskaite ar tokenu, ad-visit, business-link - paredzēti publiski vai ar Stripe sesiju;

## Vitest

- `lib/api-auth-audit.test.ts` - statiskas pārbaudes (admin, cron, iriss, b2b-demo, partner).
- `lib/admin-api-auth-guard.test.ts` - admin route auth helper.
- `lib/admin-access-matrix.test.ts` - middleware + staff lomu matrica.

## Pilnā tabula (visi API route.ts)

| Fails | Grupa | Metodes | Handler auth | Middleware | Auth veids | Piezīmes |
|-------|-------|---------|--------------|------------|------------|----------|
| `app/api/ad-visit/route.ts` | cits | POST/GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/admin/ad-attribution/export/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ad-spend/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/adify-history/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/affected-client-reports/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai-polish-lv/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/fact-check-fix/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/fact-check/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/flashmax-final-review/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/incidents-summary/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/inspection-recommendations/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/listing-field-comment/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/listing-peek-comment/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/mileage-comment/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/oneauto-translate/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/price-analysis/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/seller-analysis/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/source-comment/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/sources-comparison/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/summary-analysis/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/technical-risk-analysis/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ai/tirgus-market/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/asv-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/asv-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/auction-archive-offer/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/auction-archive-report/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/auction-text-translate/route.ts` | admin | GET/POST/PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/audit-deadline-complete/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/audit-knowledge/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/audit-result-color/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/auto-records-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/auto-records-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/download/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/fona/apply/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/fona/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/fona/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/get-report/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/autodna/order-status/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/b2b-demo/tenants/[tenantId]/owners/route.ts` | admin | POST | jā | jā (admin) | b2b demo platform admin, + middleware | OK |
| `app/api/admin/b2b-demo/tenants/[tenantId]/route.ts` | admin | DELETE | jā | jā (admin) | b2b demo platform admin, + middleware | OK |
| `app/api/admin/b2b-demo/tenants/route.ts` | admin | GET/POST | jā | jā (admin) | b2b demo platform admin, + middleware | OK |
| `app/api/admin/badges/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/bg-jobs/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/blog-comments/route.ts` | admin | GET/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/blog-posts/route.ts` | admin | GET/POST/PUT/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/business-links/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/carfax/inbox/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/carvertical/apply/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/carvertical/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/carvertical/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/cc-vin-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/cc-vin-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/change-history/route.ts` | admin | GET/POST | jā | jā (admin) | admin vai staff, + middleware | auth pēc body/lasīšanas: POST |
| `app/api/admin/checkcar-import/route.ts` | admin | POST/GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/client-links/route.ts` | admin | POST/PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/client-links/send-email/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/client-report-link/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/company-verify/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/consultation-draft/route.ts` | admin | GET/POST/PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/consultation-slot-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/contradiction-feedback/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/contradiction-feedback/weekly/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/copilot/feedback/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/copilot/pdf-blob-upload/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/copilot/route.ts` | admin | GET/DELETE/POST/PUT | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/copilot/vendor-pdf/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/csdd-tech-data/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/csp-reports/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-check/deliver/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-check/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-check/route.ts` | admin | GET/POST/PATCH/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-check/server-pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-coverage-kb/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/checkthisreg/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/notify-email/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/refund/preview/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/refund/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/send-pdf/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/shadow-feedback/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/shadow-gate/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-data/shadow-stats/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-forecast/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/dealer-photos/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/debug/persistence/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/apply/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/paid/auto-send/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/paid/auto-status/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/paid/report/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/paid/sms-link/route.ts` | admin | POST/GET | jā | jā (admin) | admin sesija, + middleware | POST: JSON pirms auth helper handle() |
| `app/api/admin/ecsdd/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ecsdd/session/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/google-contacts/oauth/callback/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/google-contacts/oauth/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/google-sessions/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/incident-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/incident-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/invoice/[sessionId]/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/invoice/[sessionId]/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/cela-bez-logistikas/route.ts` | admin | GET/POST | jā | jā (admin) | admin vai staff, tikai admin, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/cenu-lapa/[id]/route.ts` | admin | GET/PATCH | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/[fileId]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/iegade/[id]/route.ts` | admin | GET/PATCH | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/izdevumi/[id]/route.ts` | admin | GET/PATCH | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/main-foto-atiestatit/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/[dropboxId]/route.ts` | admin | GET | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/route.ts` | admin | GET | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/route.ts` | admin | GET/POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/route.ts` | admin | GET/PATCH | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/saite/route.ts` | admin | GET/POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/statuss/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/bulk-import/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/pamatdati/route.ts` | admin | GET/POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/serviss/[id]/faili/[fileId]/route.ts` | admin | GET | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/serviss/[id]/route.ts` | admin | GET/PATCH | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/serviss/[id]/skenet/route.ts` | admin | POST | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-autoparks-v2/vesture/[id]/route.ts` | admin | GET | jā | jā (admin) | autoparks v2, + middleware | OK |
| `app/api/admin/iriss-listings/damage-translate/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/dismiss/route.ts` | admin | PATCH | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/gone/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/login/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/marks/route.ts` | admin | GET/PATCH | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/match-status/route.ts` | admin | PATCH | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/order-ov/route.ts` | admin | GET/PUT | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/photos-zip/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/reset/route.ts` | admin | POST | jā | jā (admin) | tikai admin, + middleware | OK |
| `app/api/admin/iriss-listings/search-costs/route.ts` | admin | GET/PUT | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/session-health/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/sync-now/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-listings/vin-ocr/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-logistics/address-place/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/address-suggest/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/auction-sources/[id]/route.ts` | admin | PATCH/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/auction-sources/route.ts` | admin | GET/PUT/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/[id]/bundle/route.ts` | admin | GET | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/[id]/files/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/[id]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/dropbox-migrate/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/dropbox-sync/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/files/[fileId]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/route.ts` | admin | GET/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/autoparks/sasaiste/route.ts` | admin | GET/POST | jā | jā (admin) | tikai admin, + middleware | OK |
| `app/api/admin/iriss-logistics/cabinet-access/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | IRISS prefiks: getAdminSession (staff bloķēts handlerī) |
| `app/api/admin/iriss-logistics/cabinet-prefs/route.ts` | admin | GET/PATCH | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/cargo-plan/route.ts` | admin | GET/PUT/PATCH | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/directions/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/documents/[id]/route.ts` | admin | GET/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/driver-link/route.ts` | admin | POST/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/geocode/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/maps-config/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/maps-usage/route.ts` | admin | GET | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/[id]/cabinet/route.ts` | admin | GET | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/[id]/documents/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/[id]/pickup/route.ts` | admin | PATCH | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/[id]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/[id]/saite/route.ts` | admin | GET/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/orders/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/parse-listing/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/points/route.ts` | admin | GET/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/route-templates/[id]/route.ts` | admin | PATCH/DELETE | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/route-templates/route.ts` | admin | GET/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-logistics/route.ts` | admin | GET | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss-marketplace/estimate/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-marketplace/load/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-marketplace/status/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-marketplace/usage/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-offer-seed/cars/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-offer-seed/from-link/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-offer-seed/photo/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-offer-seed/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-offer-seed/translate-damage/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/client-links/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/dzintarzeme-tame/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/google-contact/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/client-link/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/print/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/offers/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/print/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/read-listing/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/restore/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/room-hits/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/[id]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/apraksti-translate/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/ecarstrade-links/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/export/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/google-contacts-backfill/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/list-order/route.ts` | admin | GET/PUT | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pasutijumi/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pavadzimes/[id]/pdf/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pavadzimes/[id]/route.ts` | admin | POST/DELETE | jā | jā (admin) | tikai admin, staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pavadzimes/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-pavadzimes/upload/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-piedavajumi/[id]/foto/[n]/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-piedavajumi/[id]/route.ts` | admin | GET/PATCH/POST/DELETE | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-piedavajumi/cars/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-piedavajumi/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-scan/[id]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-scan/ecarstrade-links/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-scan/list-order/route.ts` | admin | GET/PUT | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-scan/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss-settings/route.ts` | admin | GET/PUT | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/iriss/autoparks/accepted-for-trade/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, loģistika, + middleware | OK |
| `app/api/admin/iriss/logistika/points/route.ts` | admin | GET/POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss/logistika/print/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss/logistika/route/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss/logistika/totp/route.ts` | admin | POST | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss/logistika/trips/route.ts` | admin | GET | jā | jā (admin) | loģistika, + middleware | OK |
| `app/api/admin/iriss/vpn/route.ts` | admin | GET/POST | jā | jā (admin) | tikai admin, + middleware | OK |
| `app/api/admin/iriss/waybill-requests/[id]/pdf/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss/waybill-requests/[id]/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/iriss/waybill-requests/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/izmaksas/route.ts` | admin | GET/PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/izmaksas/thresholds/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/kfzgutachten/list/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/kfzgutachten/parse/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/limits/route.ts` | admin | GET | jā | jā (admin) | admin vai staff, + middleware | OK |
| `app/api/admin/listing-analysis-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/listing-analysis-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/listing-cover-from-photo/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/listing-peek-comment/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/listing-peek-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/listing-peeks/open-count/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/login/google/callback/route.ts` | admin | GET | nē | jā (admin) | middleware (decideAdminApiGate) | OK |
| `app/api/admin/login/google/route.ts` | admin | GET | nē | jā (admin) | middleware (decideAdminApiGate) | OK |
| `app/api/admin/login/route.ts` | admin | POST | nē | jā (admin) | middleware (decideAdminApiGate) | OK |
| `app/api/admin/logout/route.ts` | admin | POST | nē | jā (admin) | middleware (decideAdminApiGate) | OK |
| `app/api/admin/ltab/apply/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ltab/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/ltab/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/manual-orders/checkout/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/manual-orders/route.ts` | admin | POST/PATCH/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/manual-orders/send/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/menu-layout/route.ts` | admin | GET/PUT | jā | jā (admin) | admin vai staff, + middleware | OK |
| `app/api/admin/message-templates/[id]/history/[ts]/restore/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/[id]/history/[ts]/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/[id]/history/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/[id]/reset/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/[id]/route.ts` | admin | PUT | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/[id]/test/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/message-templates/whatsapp-prefill/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/notify-blob-upload/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/notify-report-ready/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-client-marks/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-draft/client-event/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-draft/presence/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-draft/route.ts` | admin | GET/POST/PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-draft/seed-from-stripe/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-dropbox-sync/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-dropbox-upload/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-plate-vin-resolve/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-upsell/mark/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-upsell/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-upsell/send/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-vin-scan-photos/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/order-vin-scan/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/orders/active-count/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/orders/export/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/orders/unread-ids/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/outvin/capabilities/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/outvin/history/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/outvin/purchase/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/partner-client-report/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partner-leads/[id]/route.ts` | admin | PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/[id]/embed/route.ts` | admin | PATCH | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/[id]/route.ts` | admin | GET/PATCH/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/[id]/wallet/route.ts` | admin | GET/PATCH/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/invites/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/partners/unseen-count/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/pkd-commission-invoice/[invoiceId]/route.ts` | admin | GET/PUT | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/pkd-commission-invoice/create/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/pkd-commission-invoice/pdf/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/prepare-draft/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/pro-today/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/push/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin vai staff, + middleware | OK |
| `app/api/admin/quick-evals/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/report-pdf/route.ts` | admin | POST/GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/report-pdf/upload/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/report-preview/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/report-translate/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/reports/ai-extract/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/reports/parse-pdf/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/scrape-listing/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/search/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/source-block-photo/pdf-batch/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/source-block-photo/route.ts` | admin | GET/POST/DELETE | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/asv/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/joj/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/oneautoapi/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/speckr/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/thecarapi/photo/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/sources/thecarapi/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/staff/accept-invite/route.ts` | admin | GET/POST | nē | jā (admin) | middleware (decideAdminApiGate) | OK |
| `app/api/admin/staff/users/[id]/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | staff API: tikai getAdminSession (vajadzētu requireAdminOnlyApi) |
| `app/api/admin/staff/users/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | staff API: tikai getAdminSession (vajadzētu requireAdminOnlyApi) |
| `app/api/admin/traficom/apply/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/traficom/pdf/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/traficom/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/traficom/session/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/unpaid-orders/[sessionId]/hide/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/unpaid-orders/[sessionId]/preview/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/unpaid-orders/[sessionId]/remind/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/unpaid-orders/route.ts` | admin | GET | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/vendor-archive-photos/move/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/vendor-archive-photos/route.ts` | admin | POST | jā | jā (admin) | admin sesija, + middleware | OK |
| `app/api/admin/vin-history/route.ts` | admin | GET/POST | jā | jā (admin) | tikai admin, + middleware | OK |
| `app/api/admin/vin-memory-archive/route.ts` | admin | GET/DELETE/POST | jā | jā (admin) | tikai admin, + middleware | OK |
| `app/api/admin/vin-memory/route.ts` | admin | GET | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/vin-scan/camera-ocr/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/vin-scan/history/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/vin-scan/route.ts` | admin | GET/POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/admin/vin-scan/smartid/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | IRISS prefiks: getAdminSession (staff bloķēts handlerī) |
| `app/api/admin/vin-scan/traficom/route.ts` | admin | GET/POST | jā | jā (admin) | admin sesija, + middleware | IRISS prefiks: getAdminSession (staff bloķēts handlerī) |
| `app/api/admin/vin-sources/fetch/route.ts` | admin | POST | jā | jā (admin) | staff sadaļa, + middleware | OK |
| `app/api/ai/analyze/route.ts` | cits | POST | jā | nē | admin sesija | OK |
| `app/api/atskaite/[token]/route.ts` | cits | GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/autodna/relay-callback/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/b2b-demo/auction-sessions/route.ts` | b2b | GET/POST/DELETE | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/bootstrap/route.ts` | b2b | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/b2b-demo/login/route.ts` | b2b | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/b2b-demo/logout/route.ts` | b2b | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/b2b-demo/me/route.ts` | b2b | GET | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/orders/[id]/history/route.ts` | b2b | GET/POST | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/orders/[id]/offer/[offerId]/pdf/route.ts` | b2b | GET | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/orders/[id]/pdf/route.ts` | b2b | GET | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/orders/[id]/route.ts` | b2b | GET/PATCH/DELETE | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/orders/route.ts` | b2b | GET/POST | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/settings/route.ts` | b2b | GET/PATCH | jā | nē | b2b demo sesija | OK |
| `app/api/b2b-demo/users/route.ts` | b2b | GET/POST | jā | nē | b2b demo sesija | OK |
| `app/api/blog-comments/route.ts` | cits | GET/POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/blog-views/route.ts` | cits | POST/GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/business-link/checkout/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/carfax/pdf-inbox/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/carvertical/login-code/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/carvertical/relay-callback/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/mini-csdd/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/partner/route.ts` | partner | GET/POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/partner/topup/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/route.ts` | cits | GET/POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/test-pricing/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/checkout/upsell/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/client-link/checkout/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/admin-audit-sla-warning/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/admin-drafts-daily-backup/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/auction-archive-remind/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/business-poga-digest/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/contradiction-dismissed-digest/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/contradiction-feedback-weekly/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/csdd-paid-auto/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/dealer-coverage-refresh/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/dealer-data-sweep/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/iriss-autoparks-registrs/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/iriss-listings-daily-sync/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/iriss-marketplace-auto/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/iriss-marketplace-ttl/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/iriss-offer-deadlines/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/iriss-waybill-reminders/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/izmaksas-snapshots/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/morning-summary/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/order-auto-intake/route.ts` | cron | POST | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/order-listing-history-retry/route.ts` | cron | POST | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/quick-eval-cleanup/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/review-ask/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/termini-atgadinajumi/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/unpaid-orders-remind/route.ts` | cron | GET | jā | nē | cron bearer | OK |
| `app/api/cron/vin-memory-auction-ingest/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/vin-memory-lot-vins/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/vin-memory-sync/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/vin-model-learn/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/cron/vin-scan-canary/route.ts` | cron | GET | jā | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/csp-report/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/ctr/ingest/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/ecsdd/paid-sms/route.ts` | cits | GET/POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/ecsdd/pdf-inbox/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/ecsdd/relay-callback/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/invoice/download/route.ts` | cits | GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/iriss-offer-link/respond/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/iriss-piedavajums/respond/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/iriss/aivars/ttr/route.ts` | iriss | GET/POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-plates/route.ts` | iriss | GET/POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/claim/route.ts` | iriss | POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/events/route.ts` | iriss | POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/release/route.ts` | iriss | POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/result/route.ts` | iriss | POST | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/route.ts` | iriss | GET | jā | nē | aivars bearer | OK |
| `app/api/iriss/aivars/waybill-requests/[id]/status/route.ts` | iriss | - | nē | nē | nav skaidrs / iespējams publisks | re-export (skatīt avota route) |
| `app/api/iriss/aivars/waybill-requests/route.ts` | iriss | GET | jā | nē | aivars bearer | OK |
| `app/api/iriss/csdd-registrs/route.ts` | iriss | POST | jā | nē | csdd registrs bearer | OK |
| `app/api/iriss/logistics/cars/route.ts` | iriss | POST | jā | nē | logistics upload bearer | OK |
| `app/api/iriss/logistics/documents/route.ts` | iriss | POST | jā | nē | logistics upload bearer | OK |
| `app/api/iriss/pavadzimes/sync/route.ts` | iriss | POST | jā | nē | pavadzimes sync secret | OK |
| `app/api/izvele/[token]/foto/[n]/route.ts` | cits | GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/izvele/[token]/route.ts` | cits | POST/GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/listing-peek/route.ts` | cits | POST | jā | nē | admin sesija | auth pēc body/lasīšanas: POST |
| `app/api/ltab/relay-callback/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/operator-order/route.ts` | cits | GET/POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/archive/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/business-poga/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/credits/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/invoice/[sessionId]/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/lead/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/login/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/me/email/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/me/password/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/me/route.ts` | partner | GET/PATCH | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/orders/bulk-check/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/orders/bulk/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/orders/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/password/forgot/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/password/reset/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/register/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/report/[sessionId]/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/session/route.ts` | partner | POST/DELETE | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/verify/resend/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/verify/route.ts` | partner | POST | nē | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/wallet/bulk/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/wallet/purchase/route.ts` | partner | POST | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/wallet/raw/[orderId]/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/partner/wallet/route.ts` | partner | GET | jā | CSRF mutating | nav skaidrs / iespējams publisks | OK |
| `app/api/provin-select-consultation/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/sample-report-click/route.ts` | cits | POST/GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/traficom/relay-callback/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/vin-dekoders/event/route.ts` | cits | POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/vin-dekoders/route.ts` | cits | GET | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/webhooks/dropbox-pavadzimes/route.ts` | cits | GET/POST | nē | nē | nav skaidrs / iespējams publisks | OK |
| `app/api/webhooks/stripe/route.ts` | cits | GET/POST | nē | nē | stripe webhook | OK |

## Aizdomīgie (īss saraksts)

- `app/api/admin/change-history/route.ts`: auth pēc body/lasīšanas: POST
- `app/api/admin/ecsdd/paid/sms-link/route.ts`: POST: JSON pirms auth helper handle()
- `app/api/admin/iriss-logistics/cabinet-access/route.ts`: IRISS prefiks: getAdminSession (staff bloķēts handlerī)
- `app/api/admin/staff/users/[id]/route.ts`: staff API: tikai getAdminSession (vajadzētu requireAdminOnlyApi)
- `app/api/admin/staff/users/route.ts`: staff API: tikai getAdminSession (vajadzētu requireAdminOnlyApi)
- `app/api/admin/vin-scan/smartid/route.ts`: IRISS prefiks: getAdminSession (staff bloķēts handlerī)
- `app/api/admin/vin-scan/traficom/route.ts`: IRISS prefiks: getAdminSession (staff bloķēts handlerī)
- `app/api/iriss/aivars/waybill-requests/[id]/status/route.ts`: re-export (skatīt avota route)
- `app/api/listing-peek/route.ts`: auth pēc body/lasīšanas: POST
