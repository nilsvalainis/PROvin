# Vienots audita parāda reģistrs

Atjaunināts: 2026-12-04. **1. solis:** tikai šis dokuments un `lib/debt-register.test.ts`; produkta kods nemainīts.

Šis reģistrs apkopo `*_KNOWN_DEBT_COUNT` un `it.todo` no audita Vitest failiem. Kamēr atsevišķie auditi ir atvērtos PR, šeit fiksēts **jaunākais** variants no `origin/cursor/*` zariem (nevis obligāti `main`).

**Kopā atvērtais parāds (visos auditos, atvērtie PR):** 313 (sk. `DEBT_REGISTER_TARGET` testā). **`main`:** 0 failu ar `KNOWN_DEBT_COUNT` - `DEBT_REGISTER_TOTAL = 0`.

## Kopsavilkuma tabula pa auditiem

| Audits / dokuments | Tests (`lib/`) | Konstante | KNOWN_DEBT | `it.todo` | Sakrīt? | `docs/audits` statuss |
|--------------------|-----------------|-----------|------------|-------------|---------|-------------------------|
| a11y-static-scan.md | `lib/a11y-static-scan.test.ts` | `a11y-known-debt.json` (255) | 255 | 255 | jā | PR #1652, nav `docs/audits/*.md` |
| action-feedback.md | `lib/action-feedback-audit.test.ts` | `ACTION_FEEDBACK_KNOWN_DEBT_COUNT` | 30 | 30 | jā | zarā cursor/action-feedback-audit-71db |
| admin-list-search.md | `lib/admin-list-search-audit.test.ts` | `LIST_SEARCH_KNOWN_DEBT_COUNT` | 0 | 3 | **nē** | nav repozitorijā |
| admin-staff-audit-catalog.md | `lib/admin-staff-audit-catalog.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| alerting.md | `lib/alerting-audit.test.ts` | `ALERTING_KNOWN_DEBT_COUNT` | 4 | 4 | jā | zarā cursor/audits-alerting-be02 |
| analytics-consent.md | `lib/analytics-consent-audit.test.ts` | `ANALYTICS_CONSENT_KNOWN_DEBT_COUNT` | 8 | 8 | jā | zarā cursor/analytics-consent-audit-b70b |
| api-catalogue.md | `lib/api-catalogue-audit.test.ts` | `API_CATALOGUE_KNOWN_DEBT_COUNT` | 15 | 15 | jā | zarā cursor/api-catalogue-audit-c539 |
| api-rate-limit-inventory.md | `lib/api-rate-limit-inventory.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| audit-trail.md | `lib/audit-trail-audit.test.ts` | `AUDIT_TRAIL_KNOWN_DEBT_COUNT` | 16 | 18 | **nē** | zarā cursor/audit-trail-audit-01ee |
| ci-supply-chain.md | `lib/ci-supply-chain-audit.test.ts` | `(nav eksporta)` | ? | 4 | ? | nav repozitorijā |
| client-network-resilience.md | `lib/client-network-resilience-audit.test.ts` | `CLIENT_NET_KNOWN_DEBT_COUNT` | 4 | 4 | jā | zarā cursor/client-network-resilience-audit-97b2 |
| client-storage.md | `lib/client-storage-audit.test.ts` | `CLIENT_STORAGE_KNOWN_DEBT_COUNT` | 11 | 12 | **nē** | zarā cursor/client-storage-audit-f3ce |
| client-storage-security.md | `lib/client-storage-security-audit.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| concurrency.md | `lib/concurrency-audit.test.ts` | `CONCURRENCY_KNOWN_DEBT_COUNT` | 9 | 9 | jā | zarā cursor/concurrency-audit-67a6 |
| data-durability.md | `lib/data-durability-audit.test.ts` | `(nav eksporta)` | ? | 2 | ? | nav repozitorijā |
| destructive-actions.md | `lib/destructive-actions-audit.test.ts` | `DESTRUCTIVE_KNOWN_DEBT_COUNT` | ? | 3 | ? | zarā cursor/audits-destructive-actions-18db |
| discounts-promos.md | `lib/discounts-promos-audit.test.ts` | `PROMO_KNOWN_DEBT_COUNT` | 2 | 3 | **nē** | zarā cursor/discounts-promos-audit-1c56 |
| display-formatting.md | `lib/display-formatting-audit.test.ts` | `FORMAT_KNOWN_DEBT_COUNT` | 7 | 7 | jā | zarā cursor/display-formatting-audit-4655 |
| email-templates.md | `lib/email-templates-audit.test.ts` | `EMAIL_TEMPLATES_KNOWN_DEBT_COUNT` | 5 | 5 | jā | zarā cursor/email-templates-audit-c409 |
| external-integration-retry.md | `lib/external-integration-retry-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| file-path-security.md | `lib/file-path-security-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| global-state.md | `lib/global-state-audit.test.ts` | `GLOBAL_STATE_KNOWN_DEBT_COUNT` | 1 | 1 | jā | nav repozitorijā |
| hardcoded-values.md | `lib/hardcoded-values-audit.test.ts` | `HARDCODE_KNOWN_DEBT_COUNT` | 6 | 6 | jā | nav repozitorijā |
| identifikatoru-normalizacija.md | `lib/identifikatoru-normalizacija.test.ts` | `IDENT_NORM_KNOWN_DEBT_COUNT` | 0 | 2 | **nē** | zarā cursor/identifikatoru-normalizacija-audit-1f42 |
| image-meta.md | `lib/image-meta-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| image-proxy-known-debt.md | `lib/image-proxy-known-debt.test.ts` | `IMAGE_FILE_PROXY_KNOWN_DEBT_COUNT` | 1 | 1 | jā | nav repozitorijā |
| internal-links.md | `lib/internal-links-audit.test.ts` | `INTERNAL_LINKS_KNOWN_DEBT_COUNT` | 9 | 9 | jā | zarā cursor/internal-links-audit-8be7 |
| keyboard-shortcuts.md | `lib/keyboard-shortcuts-audit.test.ts` | `KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT` | 14 | 14 | jā (for-loop) | zarā cursor/keyboard-shortcuts-audit-5a6e |
| kill-switches.md | `lib/kill-switches-audit.test.ts` | `KILL_SWITCH_KNOWN_DEBT_COUNT` | 3 | 3 | jā | zarā cursor/audits-kill-switches-fab4 |
| list-paging.md | `lib/list-paging-audit.test.ts` | `LIST_PAGING_KNOWN_DEBT_COUNT` | 21 | 21 | jā | nav repozitorijā |
| llm-security.md | `lib/llm-security-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| lost-work-fixes.md | `lib/lost-work-fixes.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| lost-work-floating-promises.md | `lib/lost-work-floating-promises.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| lv-terminology.md | `lib/lv-terminology-audit.test.ts` | `(nav eksporta)` | ? | 8 | ? | zarā cursor/lv-terminology-audit-36e2 |
| mass-assignment.md | `lib/mass-assignment-audit.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| template-brand-separation.md | `lib/messages/template-brand-separation.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| modals-shortcuts.md | `lib/modals-shortcuts-audit.test.ts` | `MODALS_SHORTCUTS_KNOWN_DEBT_COUNT` | 13 | 13 | jā (for-loop) | zarā cursor/modals-shortcuts-audit-4010 |
| notify-system.md | `lib/notify-system-audit.test.ts` | `NOTIFY_KNOWN_DEBT_COUNT` | 3 | 4 | **nē** | nav repozitorijā |
| push-sw-security.md | `lib/push-sw-security-audit.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| react-effects.md | `lib/react-effects-audit.test.ts` | `REACT_EFFECTS_KNOWN_DEBT_COUNT` | 3 | 3 | jā | zarā cursor/react-effects-audit-f178 |
| request-limits.md | `lib/request-limits-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| schema-migration.md | `lib/schema-migration-audit.test.ts` | `SCHEMA_MIGRATION_KNOWN_DEBT_COUNT` | 7 | 7 | jā | nav repozitorijā |
| security-audit-cors.md | `lib/security-audit/cors-audit.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| security-audit-email-header-injection.md | `lib/security-audit/email-header-injection.test.ts` | `(nav eksporta)` | ? | 0 | ? | nav repozitorijā |
| server-actions-security.md | `lib/server-actions-security-audit.test.ts` | `SERVER_ACTIONS_KNOWN_DEBT_COUNT` | 1 | 2 | **nē** | nav repozitorijā |
| ssrf-external-url.md | `lib/ssrf-external-url-audit.test.ts` | `SSRF_KNOWN_DEBT_COUNT` | 1 | 1 | jā | nav repozitorijā |
| stale-data.md | `lib/stale-data-audit.test.ts` | `STALE_DATA_KNOWN_DEBT_COUNT` | 10 | 10 | jā | nav repozitorijā |
| status-transitions.md | `lib/status-transitions-audit.test.ts` | `STATUS_TRANSITIONS_KNOWN_DEBT_COUNT` | 29 | 38 | **nē** | zarā cursor/status-transitions-audit-b5dc |
| test-suite-health.md | `lib/test-suite-health-audit.test.ts` | `TEST_HEALTH_KNOWN_DEBT_COUNT` | 9 | 9 | jā | zarā cursor/test-suite-health-audit-afb1 |
| tiesibu-eskalacija-audits.md | `lib/tiesibu-eskalacija-audits.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| token-link-security.md | `lib/token-link-security-audit.test.ts` | `TOKEN_LINK_SECURITY_KNOWN_DEBT_COUNT` | 3 | 4 | **nē** | nav repozitorijā |
| ui-states.md | `lib/ui-states-audit.test.tsx` | `UI_STATES_KNOWN_DEBT_COUNT` | 14 | 14 | jā | zarā cursor/ui-states-audit-5807 |
| unsaved-changes.md | `lib/unsaved-changes-audit.test.ts` | `UNSAVED_CHANGES_KNOWN_DEBT_COUNT` | 28 | 28 | jā | zarā cursor/unsaved-changes-audit-2f72 |
| user-input-parsing.md | `lib/user-input-parsing-audit.test.ts` | `USER_INPUT_KNOWN_DEBT_COUNT` | 15 | 20 | **nē** | zarā cursor/user-input-parsing-audit-0ae2 |
| webhook-callback-security.md | `lib/webhook-callback-security-audit.test.ts` | `(nav eksporta)` | ? | 1 | ? | nav repozitorijā |
| whatsapp-templates.md | `lib/whatsapp-templates-audit.test.ts` | `WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT` | 11 | 11 | jā | zarā cursor/whatsapp-templates-audit-971c |

## Atlikušie punkti (pēc ID)

Kategorijas: **drošs - var labot** | **lēmums Claude/Nils** | **atkarīgs no cita PR/audita** | **iespējams jau izlabots - konstante/doc novecojis**

- **FB-001** (P2, drošs - var labot): manual order delete surfaces failure to the operator
- **FB-002** (P2, drošs - var labot): mobile menu layout PUT shows sync failure
- **FB-003** (P2, drošs - var labot): mobile menu layout GET hints when server layout missing
- **FB-004** (P2, drošs - var labot): IrissSaitesPanel shows load error instead of null
- **FB-005** (P2, drošs - var labot): IrissSaitesPanel POST sent/create reports failure
- **FB-006** (P2, drošs - var labot): route template list DELETE checks res.ok
- **FB-007** (P2, drošs - var labot): waybill plate strip distinguishes fetch error from empty
- **FB-008** (P2, drošs - var labot): AdminWhatsAppPdfSendButton maps errors to Latvian
- **FB-009** (P2, drošs - var labot): ConsultationDetailWorkspace maps WhatsApp PDF errors to Latvian
- **FB-010** (P2, drošs - var labot): replace window.alert with consistent inline feedback in admin lists
- **FB-011** (P2, drošs - var labot): AdminDealerDataJobStrip notice uses role=status or alert
- **FB-012** (P2, drošs - var labot): IrissLogistikaRouteTemplatesPanel notice uses role=alert
- **FB-013** (P2, drošs - var labot): AutoparksV2Izdevumi error uses role=alert
- **FB-014** (P2, drošs - var labot): PdImportPanel cars fetch shows error state
- **FB-015** (P2, drošs - var labot): B2bPartnerWalletLedger shows load error
- **FB-016** (P2, drošs - var labot): IrissKomandaAivaramChat maps API error codes to Latvian
- **FB-017** (P2, drošs - var labot): IrissKomandaAivaramChat Dropbox save uses Latvian message
- **FB-018** (P2, drošs - var labot): AdminAuditDeadlineCell maps server errors before alert
- **FB-019** (P2, drošs - var labot): AdminOrderCopilotPanel hides HTTP status from operator
- **FB-020** (P2, drošs - var labot): AdminVinRegistrySourceBlock hides HTTP status from operator
- **FB-021** (P2, drošs - var labot): OrderDetailWorkspace maps notify PDF save errors
- **FB-022** (P2, drošs - var labot): contradiction-feedback POST failure visible or retried
- **FB-023** (P2, drošs - var labot): order presence heartbeat failure policy documented or surfaced
- **FB-024** (P2, drošs - var labot): IrissSaitesPanel copy failure message
- **FB-025** (P2, drošs - var labot): unify copied-toast duration and aria-live
- **FB-026** (P2, drošs - var labot): AdminOrdersTable swipe failure uses inline not alert
- **FB-027** (P2, drošs - var labot): PiedavajumsDetail save error without HTTP code in text
- **FB-028** (P2, drošs - var labot): IrissSludinajumiListClient sync error without raw error code
- **FB-029** (P2, drošs - var labot): AdminMessageTemplatesPage maps errors to Latvian
- **FB-030** (P2, drošs - var labot): LoginForm maps server error to Latvian
### lib/admin-list-search-audit.test.ts

Skaits nesakrīt (KNOWN: 0, todo: 3). Detalizēti ID jāiekļauj kad fails ir `main`.

- **AN-001** (P2, lēmums Claude/Nils): Vercel Analytics un Speed Insights bez sīkdatņu piekrišanas (lēmums Claude/Nils)
- **AN-002** (P2, lēmums Claude/Nils): Vercel custom track() bez consent gate (lēmums Claude/Nils)
- **AN-003** (P2, lēmums Claude/Nils): gtag ADVANCED ielāde pirms klikšķa (lēmums Claude/Nils)
- **AN-005** (P2, lēmums Claude/Nils): TikTok Pixel noklusējuma ID kodā (lēmums Claude/Nils)
- **AN-007** (P2, drošs - var labot): Nav UI atkārtoti atvērt sīkdatņu iestatījumus
- **AN-008** (P2, lēmums Claude/Nils): B2B partneru konts publiskajā analītikas apjomā (lēmums Claude/Nils)
- **AN-009** (P2, drošs - var labot): Meta Purchase pārlūks + CAPI - monitorēt dedupe ar event_id
- **AN-011** (P2, lēmums Claude/Nils): Google Ads conversion bez ads piekrišanas (lēmums Claude/Nils)
- **API-003** (P2, drošs - var labot): auth_inconsistent - pārējie cron helperi (orderAutoIntake, listingHistory, u.c.)
- **API-001** (P2, drošs - var labot): test_gap - lielākā daļa maršrutu bez route.test.ts
- **API-002** (P2, drošs - var labot): test_partial - netiešā testu karte
- **API-004** (P2, lēmums Claude/Nils): auth_zone - /api/iriss/* middleware (lēmums Claude/Nils)
- **API-005** (P2, lēmums Claude/Nils): duplicate - iriss PD respond ceļi (lēmums Claude/Nils)
- **API-006** (P2, lēmums Claude/Nils): public_surface - checkout test-pricing (lēmums Claude/Nils)
- **API-007** (P2, drošs - var labot): public_surface - listing-peek
- **API-008** (P2, lēmums Claude/Nils): auth_shared_secret - operator-order (lēmums Claude/Nils)
- **API-009** (P2, lēmums Claude/Nils): error_shape - iriss-offer-link respond (lēmums Claude/Nils)
- **API-012** (P2, lēmums Claude/Nils): cron_schedule - order-listing-history-retry (lēmums Claude/Nils)
- **API-013** (P2, lēmums Claude/Nils): cron_schedule - contradiction-dismissed-digest (lēmums Claude/Nils)
- **API-014** (P2, lēmums Claude/Nils): cron_schedule - order-auto-intake (lēmums Claude/Nils)
- **API-019** (P2, lēmums Claude/Nils): possibly_unused - affected-client-reports (lēmums Claude/Nils)
- **API-021** (P2, lēmums Claude/Nils): b2b_demo - login (lēmums Claude/Nils)
- **API-022** (P2, drošs - var labot): iriss_logistics_dup - logistics cars
- **AT-001** (P2, drošs - var labot): PROVIN pasūtījuma admin darbi bez centrālā žurnāla
- **AT-002** (P2, drošs - var labot): PROVIN Izpildīts / termiņa statuss bez aktora
- **AT-003** (P2, drošs - var labot): atskaites nosūtīšana - lokāls order-client-marks žurnāls
- **AT-004** (P2, drošs - var labot): sūtījumu žurnāla ieraksts var neizdoties pēc veiksmīga e-pasta
- **AT-006** (P2, drošs - var labot): change-history nav append-only Blob līmenī (allowOverwrite)
- **AT-007** (P2, drošs - var labot): change-history apgriešana pie ADMIN_CHANGE_HISTORY_LIMIT
- **AT-010** (P2, drošs - var labot): staff audit AUDIT_CAP apgriešana
- **AT-012** (P2, drošs - var labot): B2B partnera dati un cenas bez audit trail
- **AT-013** (P2, drošs - var labot): B2B maka manuālā korekcija bez admin actor id
- **AT-014** (P2, lēmums Claude/Nils): atmaksa/refund ārpus vienotā žurnāla (tikai mēģinājumu ieraksts)
- **AT-015** (P2, drošs - var labot): B2B demo pasūtījuma dzēšana bez vēstures
- **AT-016** (P2, lēmums Claude/Nils): maksas avotu ielāde un bg-jobs bez operatora žurnāla
- **AT-018** (P2, drošs - var labot): IRISS mīkstā dzēšana nav change-history
- **AT-019** (P2, drošs - var labot): dīlera dati / Autoparks piegāde - lokāls žurnāls bez actor
- **AT-020** (P2, drošs - var labot): slēdži un vides iestatījumi bez admin audit
- **AT-022** (P2, lēmums Claude/Nils): IRISS/B2B statusa maiņa daļēji reģistrēta - PROVIN analogs trūkst
### lib/client-storage-audit.test.ts

Skaits nesakrīt (KNOWN: 11, todo: 12). Detalizēti ID jāiekļauj kad fails ir `main`.

- **CC-006** (P2, drošs - var labot): lib/blog/view-store.ts - incrementBlogView bez CAS
- **CC-007** (P2, drošs - var labot): lib/blog/comment-store.ts - appendBlogComment bez CAS
- **CC-008** (P2, drošs - var labot): lib/business-poga-stats-store.ts - dienas statistikas zudums
- **CC-012** (P2, lēmums Claude/Nils): app/api/checkout un partner/topup - Stripe sesija bez idempotences (lēmums Claude/Nils)
- **CC-013** (P2, lēmums Claude/Nils): app/api/partner/orders - neobligāta Idempotency-Key (lēmums Claude/Nils)
- **CC-014** (P2, drošs - var labot): app/api/operator-order - dubults manuālais pasūtījums
- **CC-017** (P2, drošs - var labot): lib/iriss-pasutijumi-store.ts - list_rows indekss vs ieraksts
- **CC-018** (P2, drošs - var labot): lib/b2b-demo-store.ts - procesa withLock bez starpinstancēm
- **CC-020** (P2, drošs - var labot): lib/contradiction-feedback-store.ts - žurnāla append sacensība
### lib/discounts-promos-audit.test.ts

Skaits nesakrīt (KNOWN: 2, todo: 3). Detalizēti ID jāiekļauj kad fails ir `main`.

- **EML-005** (P2, drošs - var labot): apvienot email.dealer.* un email.dealer_send.* šablonus
- **EML-007** (P2, drošs - var labot): saskaņot paraksta politiku (PROVIN.LV vs Nils) ar audit spec
- **EML-008** (P2, drošs - var labot): DZA paraksts Nils Valainis vs vienots formāts
- **EML-009** (P2, lēmums Claude/Nils): CSDD SMS triggers - tukšs html vai tikai text daļa
- **EML-012** (P2, drošs - var labot): servera pārbaude dealerCheckMentionsProvin pirms DZA sūtīšanas
### lib/identifikatoru-normalizacija.test.ts

Skaits nesakrīt (KNOWN: 0, todo: 2). Detalizēti ID jāiekļauj kad fails ir `main`.

- **LNK-006** (P2, lēmums Claude/Nils): Konsultācijas /admin/konsultacijas bez izvēlnes - apzināts bārenis vai atgūt saiti
- **LNK-007** (P2, drošs - var labot): IRISS mēneša atskaite /admin/iriss/atskaite paslēpta izvēlnē - bārenis
- **LNK-008** (P2, lēmums Claude/Nils): Pretrunu statistika tikai no /admin/statistika - nav globālās izvēlnes
- **LNK-009** (P2, lēmums Claude/Nils): /vin-dekoders nav galvenajā navigācijā - SEO bārenis (lēmums Claude/Nils)
- **LNK-011** (P2, drošs - var labot): /admin/dilera-dati PRO izvēlnē ved uz redirect uz /admin/vin-scan
- **LNK-012** (P2, drošs - var labot): /partneriem/konts/pakas page redirect - nav iekšēju linku (mirušs maršruts?)
- **LNK-013** (P3, drošs - var labot): /pasutit publiskais maršruts redirect uz sākumu - dokumentēt saites
- **LNK-014** (P2, iespējams jau izlabots - konstante/doc novecojis): E-pastos jauktas https://provin.lv un https://www.provin.lv formas
- **LNK-015** (P2, drošs - var labot): next/link uz /b/ lapām bez next-intl (apzināts, bet nav locale prefiksa)
- **KBD-001** (P2, drošs - var labot): decentralizēti globālie keydown klausītāji (~68 components)
- **KBD-002** (P2, lēmums Claude/Nils): AdminGlobalSearch ⌘K/Ctrl+K bez fokusa ievades laukā (MOD-010, lēmums)
- **KBD-003** (P2, lēmums Claude/Nils): ⌘S/Ctrl+S saglabā no jebkura fokusa (MOD-011, lēmums)
- **KBD-005** (P2, atkarīgs no cita PR/audita): vairāki Esc/bultu listeneri bez stack (MOD-012)
- **KBD-006** (P2, lēmums Claude/Nils): / īsceļis vs pārlūka quick find (lēmums Claude/Nils)
- **KBD-007** (P2, drošs - var labot): AdminPhotoLightbox bultiņas un +/- bez editable guard
- **KBD-010** (P3, lēmums Claude/Nils): rich comment ⌘B/I/U lokāli - dokumentēt kopā ar globālo ⌘S (lēmums)
- **KBD-011** (P2, lēmums Claude/Nils): WaybillReplaceDialog Esc politika (lēmums Claude/Nils)
- **KBD-013** (P2, drošs - var labot): AdminGlobalSearch Enter bubulē no search input
- **KBD-014** (P2, drošs - var labot): AdminOrderCopilot Enter sūta, Shift+Enter rinda (apzināti)
- **KBD-017** (P2, drošs - var labot): AdminDealerExtraMenu tastatūra (MOD-016)
- **KBD-018** (P3, drošs - var labot): AdminOtherPdfMenu etalons izvēlnēm (MOD-020 atsauce)
- **KBD-019** (P2, drošs - var labot): OrderDetailWorkspace portfolio modālis - atsevišķs Esc
- **KBD-020** (P3, lēmums Claude/Nils): nav operatora īsceļu dokumentācijas (lēmums Claude/Nils)
- **PG-001** (P2, drošs - var labot): PRO dashboard nelādē visu listAdminOrders() vienā SSR
- **PG-002** (P2, lēmums Claude/Nils): Stripe indeksa refresh nepaliek aiz 80×100 lapas bez brīdinājuma
- **PG-003** (P3, drošs - var labot): aktīvie PRO pasūtījumi ievēro dokumentēto lapošanas politiku
- **PG-004** (P2, lēmums Claude/Nils): orders/export atbalsta apjoma robežu vai async eksportu
- **PG-006** (P3, lēmums Claude/Nils): krāsu/ingest filtri un skaitītāji atbilst pilnai kopai vai dokumentētai porcijai
- **PG-007** (P2, drošs - var labot): badge/unread ceļi nelieto pilnu listAdminOrders katrā pieprasījumā
- **PG-008** (P2, drošs - var labot): IRISS pasūtījumu saraksts ar lapošanu, ne pilnu SSR masīvu
- **PG-011** (P3, drošs - var labot): drag-reorder režīmā DOM nepārsniedz dokumentēto loga izmēru
- **PG-012** (P2, iespējams jau izlabots - konstante/doc novecojis): IRISS filtri/sort kritiskie lauki atjaunojami no URL
- **PG-013** (P2, lēmums Claude/Nils): Autoparks saraksts ar porciju vai virtualizāciju
- **PG-014** (P3, lēmums Claude/Nils): Autoparks process kārtošana dokumentēta vai kārto statusChangedAt
- **PG-015** (P2, drošs - var labot): pavadzīmes ar skata lapošanu
- **PG-016** (P2, drošs - var labot): piedāvājumi ar porciju kā pasūtījumi
- **PG-017** (P2, drošs - var labot): radars ar loga porciju
- **PG-019** (P2, drošs - var labot): loģistika ielādē aktīvo kopu, ne visus orders.json
- **PG-020** (P2, drošs - var labot): ātro vērtējumu saraksts ļauj sasniegt visus listListingPeeks ierakstus
- **PG-021** (P2, drošs - var labot): ātro vērtējumu VIN skaits bez pilna listPaidCheckoutSessions
- **PG-022** (P2, drošs - var labot): change-history GET ar limit/cursor
- **PG-023** (P2, drošs - var labot): B2B partneri ar lapošanu pie augsta skaita
- **PG-024** (P2, drošs - var labot): google-sessions audit/sessions lapošana UI
- **PG-025** (P2, drošs - var labot): sludinājumu virtualizācijas šablons pārņemts citur (regresijas tests)
- **MOD-001** (P2, lēmums Claude/Nils): nav kopīga Tab fokusa slazda visos modāļos (tikai send/unsaved/responsive)
- **MOD-002** (P2, lēmums Claude/Nils): fokusa atgriešana nav visos overlay (tikai useDialogA11y)
- **MOD-006** (P2, drošs - var labot): dīlera sūtīšanas logs aizveras bez dirty apstiprinājuma
- **MOD-010** (P2, lēmums Claude/Nils): AdminGlobalSearch ⌘K nerēķina fokusu ievades laukā
- **MOD-011** (P2, lēmums Claude/Nils): ⌘S saglabā arī ievades laukā (apzināta politika)
- **MOD-014** (P2, drošs - var labot): body.style.overflow paralelā ar admin-scroll-lock
- **MOD-015** (P2, drošs - var labot): autoparks v2 modāļi nepilnīga aria un backdrop
- **MOD-016** (P2, drošs - var labot): AdminDealerExtraMenu role=dialog popoveram
- **MOD-017** (P2, lēmums Claude/Nils): CookieConsent bez aria-modal un Esc
- **MOD-019** (P2, drošs - var labot): AdminPhotoLightbox bez fokusa slazda un sākuma fokusa
- **MOD-020** (P3, drošs - var labot): AdminOtherPdfMenu etalons (dokumentācijas atsauce)
- **MOD-021** (P2, drošs - var labot): HeroOrderCardV6 sheet bez scroll lock
- **MOD-022** (P2, drošs - var labot): BlackFridayB atsevišķs body.overflow mehānisms
### lib/notify-system-audit.test.ts

Skaits nesakrīt (KNOWN: 3, todo: 4). Detalizēti ID jāiekļauj kad fails ir `main`.

### lib/server-actions-security-audit.test.ts

Skaits nesakrīt (KNOWN: 1, todo: 2). Detalizēti ID jāiekļauj kad fails ir `main`.

- **SD-003** (P2, lēmums Claude/Nils): public locale pages revalidate or dynamic when prices or FAQ change (lēmums Claude/Nils)
- **SD-004** (P2, lēmums Claude/Nils): Black Friday env switch works without full rebuild (lēmums Claude/Nils)
- **SD-005** (P2, lēmums Claude/Nils): pricing hero amounts match checkout source after deploy policy (lēmums Claude/Nils)
- **SD-011** (P2, lēmums Claude/Nils): blog ISR fallback when revalidatePath fails (lēmums Claude/Nils)
- **SD-012** (P2, lēmums Claude/Nils): sitemap revalidate includes new blog slugs promptly (lēmums Claude/Nils)
- **SD-013** (P2, drošs - var labot): listing-peek and b2b partner 3s read cache badge lag
- **SD-014** (P2, drošs - var labot): provin-kb catalogCache reset on yaml updates in dev
- **SD-015** (P2, drošs - var labot): ECB daily rates cache midnight edge across instances
- **SD-016** (P2, drošs - var labot): unstable_cache uses tags if introduced
- **SD-017** (P2, drošs - var labot): react/cache wrappers stay request-scoped only
- **PROVIN-01** (P2, drošs - var labot): vienots OrderWorkflowStatus enum
- **PROVIN-02** (P2, drošs - var labot): dealerSends / auditSends neatgriezeniskums
- **PROVIN-03** (P2, drošs - var labot): fullyReversed + DealerDataJob force ielase
- **PROVIN-04** (P2, drošs - var labot): atkārtotas sūtīšanas idempotence matrica
- **DEALER-02** (P2, drošs - var labot): status done pēc refund caur tiešu upsert
- **DEALER-03** (P2, drošs - var labot): klusā nezināma statusa normalizācija
- **DEALER-04** (P2, drošs - var labot): strukturēta DealerDataJob statusa vēsture
- **DEALER-05** (P2, drošs - var labot): cron stale running -> failed pret operatoru
- **DEALER-06** (P2, lēmums Claude/Nils): notify-email atkārtojumu politika
- **PD-01** (P2, drošs - var labot): store PATCH status ārpus applyIrissPdAction
- **PD-02** (P2, drošs - var labot): revert/reopen biznesa neatgriezeniskums
- **PD-03** (P2, drošs - var labot): expired effective vs stored status UI
- **AP-01** (P2, drošs - var labot): changeAutoparksStatusV2 jebkura pāreja
- **AP-02** (P2, drošs - var labot): restoreAutoparksCarV2 no sold
- **AP-03** (P2, drošs - var labot): v1 events vs v2 history konsekvence
- **AP-04** (P2, drošs - var labot): syncSoldOrders atkārtojuma risks
- **WB-01** (P2, drošs - var labot): legacy stage partraukt
- **WB-02** (P2, drošs - var labot): stop request issued vs pārtraukta
- **WB-03** (P2, drošs - var labot): lifecycle bez glabātas vēstures
- **LOG-01** (P2, drošs - var labot): upsertLogisticsOrder brīvās statusa pārejas
- **LOG-02** (P2, drošs - var labot): wake no delivered/picked_up
- **LOG-04** (P2, drošs - var labot): kravas bucket vs order status
### lib/token-link-security-audit.test.ts

Skaits nesakrīt (KNOWN: 3, todo: 4). Detalizēti ID jāiekļauj kad fails ir `main`.

- **UC-001** (P2, lēmums Claude/Nils): PRO pasūtījums - navigācija/tab aizvēršana bez lietotāja confirm, tikai flush
- **UC-002** (P2, drošs - var labot): PRO darba zona AdminSaveButton bez dirty indikatora
- **UC-003** (P2, drošs - var labot): PRO mobilais Saglabāts statuss var šķist veiksmīgs pēc kļūdas
- **UC-004** (P2, drošs - var labot): Tekstu šabloni - AdminSaveButton vienmēr dirty
- **UC-005** (P2, drošs - var labot): Tekstu šabloni - šablona/kanāla pārslēgšana zaudē nesaglabāto
- **UC-006** (P2, lēmums Claude/Nils): Blogu redaktors - nav nesaglabātu izmaiņu aizsardzības
- **UC-007** (P2, drošs - var labot): B2B partnera rediģēšana - nav dirty/guard
- **UC-008** (P2, iespējams jau izlabots - konstante/doc novecojis): B2B jauns partneris - Aizvērt bez apstiprinājuma
- **UC-009** (P2, drošs - var labot): IrissUnsavedChangesGuard neķer router.push/replace
- **UC-010** (P2, iespējams jau izlabots - konstante/doc novecojis): IRISS pasūtījums - Jauns PD navigācija bez save
- **UC-011** (P2, drošs - var labot): IRISS pasūtījums - PD no sludinājuma/legacy bez save
- **UC-012** (P2, drošs - var labot): IRISS radars - Esc/dzēšanas navigācijas malas
- **UC-013** (P2, drošs - var labot): IRISS lietotāji - pārslēgt/aizvērt ar dirty sadaļām
- **UC-014** (P2, drošs - var labot): Autoparks inline - Esc atmet bez saglabāšanas
- **UC-015** (P2, drošs - var labot): Autoparks inline - tab aizvēršana pirms blur saglabāšanas
- **UC-016** (P2, lēmums Claude/Nils): Autoparks kabinets - cilnes maiņa nesagaida PATCH
- **UC-017** (P2, lēmums Claude/Nils): Konsultācija - tikai localStorage beforeunload
- **UC-018** (P2, drošs - var labot): AdminOrderDetailView orderEdits - flush bez dialoga
- **UC-019** (P2, drošs - var labot): Piedāvājums - autosave un manuālā darbība race mitigācija
- **UC-020** (P2, drošs - var labot): Piedāvājums - Saglabāts laiks no updatedAt
- **UC-021** (P2, lēmums Claude/Nils): Izmaksas CostEditForm - dubulta submit iespēja
- **UC-022** (P2, drošs - var labot): PKD komisijas rēķins - nav unsaved guard
- **UC-023** (P2, drošs - var labot): AdminSavableTextField - Saglabāt ≠ serveris
- **UC-024** (P2, drošs - var labot): Globālā meklēšana router.push IRISS kontekstā
- **UC-025** (P2, drošs - var labot): PRO divas cilnes - konflikta UI vs paralēla rediģēšana
- **UC-026** (P2, drošs - var labot): IRISS lietotāji - invite modālis bez dirty confirm
- **UC-027** (P2, drošs - var labot): B2B partneris - validācijas kļūda, ievads paliek (pārbaude)
- **UC-028** (P3, iespējams jau izlabots - konstante/doc novecojis): Piedāvājums jauns - nav ilgstoša guard (dokumentēts)
- **DEBT-003** (P2, drošs - var labot): type=\
- **DEBT-004** (P2, drošs - var labot): B2B arhīva datumu filtri ar kopīgu helper
- **DEBT-008** (P2, drošs - var labot): pkd-commission-invoice-pdf EUR parse (PDF kods)
- **DEBT-011** (P2, drošs - var labot): dealer-check-store mileage teksts / robežas
- **DEBT-012** (P2, drošs - var labot): PiedavajumsDetail mileageKm parse
- **DEBT-013** (P2, lēmums Claude/Nils): vienota tālruņa politika order vs IRISS
- **DEBT-014** (P2, drošs - var labot): admin-whatsapp-phone dublēts ar kopīgu helper
- **DEBT-015** (P2, drošs - var labot): meta-capi tālrunis vs checkout glabātais
- **DEBT-016** (P2, drošs - var labot): Business link companyReg validācija
- **DEBT-017** (P2, drošs - var labot): invoice-buyer reģ. nr. normalizācija
- **DEBT-018** (P2, drošs - var labot): B2B quote vatNumber validācija
- **DEBT-019** (P2, drošs - var labot): IBAN MOD-97 ja parādās lietotāja lauks
- **DEBT-021** (P2, drošs - var labot): admin VIN lauki vienmēr sanitizeVinInput
- **DEBT-022** (P2, lēmums Claude/Nils): e-pasta lowercase politika checkout vs admin
- **DEBT-023** (P2, drošs - var labot): e-pasta NBSP/zero-width normalizācija
- **WA-005** (P2, drošs - var labot): buildIrissPdWhatsAppText formējums
- **WA-006** (P2, lēmums Claude/Nils): IRISS PD WhatsApp valodas politika
- **WA-009** (P2, drošs - var labot): public/p/k8n2qm4w.html wa.me no env
- **WA-010** (P2, drošs - var labot): WhatsAppFab prefill
- **WA-011** (P2, drošs - var labot): PROVIN vs IRISS brendings uzraudzība
- **WA-014** (P2, drošs - var labot): summas formāts šablonos
- **WA-015** (P2, drošs - var labot): Unicode garās svītras
- **WA-016** (P2, drošs - var labot): operatora brīvais whatsappText
- **WA-017** (P3, lēmums Claude/Nils): daudzvalodu politika dokumentēta

## Lēmumi Claude/Nils (grupēti)

### B2B / zīmols / veidnes
- Template brand separation (PR #1623): IRISS koplietošana ar PROVIN parakstu, B2B paraugi, „dīlera dati” nosaukums.
- Identifikatoru normalizācija (PR #1693): e-pasta reģistrs, IDN domēni - `it.todo` „lēmums”.

### UI / dizains / a11y
- A11y statiskais skeneris (PR #1652): 255 known-debt; P1/P2 labojumi pa failiem (nav masveida šajā solī).
- Modāļi (PR #1735): MOD-006 dirty politika, MOD-010/011 ⌘K/⌘S, MOD-017 cookie, MOD-019 lightbox.
- Tastatūras īsceļi (PR #1749): KBD-002, KBD-003, KBD-005 (saistīts ar modāļiem), KBD-020 operatora docs.

### Admin žurnāls / API / drošība
- Audit trail (PR #1739): Blob/DB shēmas migrācijas un vēsturisko ierakstu masveida labojumi.
- API katalogs (PR #1719): IRISS middleware, cron politika, Stripe POST, partneru virsma.

### Pavadzīmes / IRISS / e-pasti
- E-pasta veidņu audits (PR #1758): gaida 1. soli dokumentu.
- WhatsApp šabloni, paziņojumi: produkta teksti un kanālu politika.

### Maksas avoti / AI
- LLM security, SSRF, webhook: maksas/ārējie zvani - tikai ar Nila „jā”.

## Dublikāti starp auditiem

| Tēma | Kur atkārtojas | Piezīme |
|------|----------------|---------|
| Esc / fokusa slazds / scroll lock | MOD-*, KBD-005, unsaved-changes | Vienots `useDialogA11y` virzienā (PR #1735); nesaglabātās izmaiņas atsevišķi |
| ⌘K / ⌘S | MOD-010/011, KBD-002/003 | Vienota admin īsceļu politika |
| `invalid_json` / API kļūdu formas | API catalogue, user-input | Harmonizēt pēc API PR merge |
| Client storage / push SW | client-storage-audit, push-storage-security | Vienots drošības audits |
| Admin staff route katalogs | vairāki admin-staff zari | Viens katalogs `admin-staff-audit-catalog` |

## Iespējami jau izlaboti (konstante/doc novecojis)

Pārbaudīts pret `main` avotu 2026-12-04 (bez testu labošanas šajā solī):

| ID / vieta | Piezīme |
|------------|---------|
| MOD-012 Esc stack | `lib/dialog-a11y-stack.ts` vēl **nav** `main` (PR #1735) |
| MOD-003..009, 013, 018 | `useDialogA11y` un send dialogi tikai PR #1735 zarā |

## Skaits nesakrīt: konstante vs `it.todo` (2026-12-04)

Šajā solī **netiek** laboti attiecīgie audita testi. `lib/debt-register.test.ts` reģistrē kā `it.todo` (DR-REGR-*), ja fails jau ir `main` un skaits nesakrīt.

| Reģistrs | Tests | KNOWN_DEBT | todo (efektīvs) | Piezīme |
|---------|-------|------------|-----------------|---------|
| DR-REGR-01 | `admin-list-search-audit.test.ts` | 0 | 3 | todo pārsniedz konstanti |
| DR-REGR-02 | `audit-trail-audit.test.ts` | 16 | 18 | PR #1739 |
| DR-REGR-03 | `client-storage-audit.test.ts` | 11 | 12 | |
| DR-REGR-04 | `discounts-promos-audit.test.ts` | 2 | 3 | |
| DR-REGR-05 | `identifikatoru-normalizacija.test.ts` | 0 | 2 | lēmumu todo |
| DR-REGR-06 | `notify-system-audit.test.ts` | 3 | 4 | |
| DR-REGR-07 | `server-actions-security-audit.test.ts` | 1 | 2 | |
| DR-REGR-08 | `status-transitions-audit.test.ts` | 29 | 38 | |
| DR-REGR-09 | `token-link-security-audit.test.ts` | 3 | 4 | |
| DR-REGR-10 | `user-input-parsing-audit.test.ts` | 15 | 20 | |

---

CI: `lib/debt-register.test.ts`. Atjaunināt kopā ar šo failu, kad audit PR sapludina uz `main`.
