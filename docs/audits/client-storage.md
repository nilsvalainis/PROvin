# Pārlūka krātuves audits (PROVIN / IRISS)

**Datums:** 2025-12-04 (atjaunināts: 2. solis drošības palīgi)  
**Apjoms:** `components/`, `app/`, `lib/` (PDF kods nav mainīts)  
**Metode:** statiska koda pārbaude + `lib/safe-browser-storage.ts`, `lib/client-storage-registry.ts`  
**Pilns rindu saraksts:** [client-storage-inventory.tsv](./client-storage-inventory.tsv)

## 2. solis (šis PR): kas implementēts

| Modulis | Mērķis |
|---------|--------|
| `lib/safe-browser-storage.ts` | `get/set/remove` ar try/catch, `parseStorageJson`, izmēra limits |
| `lib/client-storage-registry.ts` | Atslēgu klase: `cache` / `draft` / `preference` |
| `lib/admin-logout-client.ts` | Iziet: notīra **tikai kešu**, tad `POST /api/admin/logout` |
| `lib/client-storage-purge.ts` | Melnraksti vecāki par **30 d** (ja ir `savedAt`) |
| `lib/vin-scan/local-snapshot-cache.ts` | VIN SCAN kešs: max **48** atslēgas, **30 d** TTL |
| `lib/admin-copilot-local-storage.ts` | Copilot pozīcija/čats (serveris kanons; lokāli = kešs) |
| `lib/consultation-workspace-backup.ts` | Validēts backup masīvs |
| `AdminClientStorageMaintenance` | Admin layout: purge + LIST migrācija |

**Atlikušais parāds:** `CLIENT_STORAGE_KNOWN_DEBT_COUNT = 11` (`lib/client-storage-audit.test.ts`). Melnrakstu pilna tīrīšana pie logout un P1 PII politika - **lēmums Claude/Nils**.

## Kopsavilkums

| Joma | localStorage | sessionStorage | IndexedDB | `document.cookie` |
|------|-------------|----------------|-----------|-------------------|
| Publiskā vietne | piekrišana, tēma | reklāmu visit, blog/guide | - | piekrišana, UTM |
| PRO admin | darba zona, order-edits, copilot, VIN scan, UI | badge kešs, flash | portfelis (legacy+migrācija) | `admin_ws` |
| IRISS admin | pasūtījumi, piedāvājumi, listings, loģistika | draft handoff | autoparks scan rinda | `admin_ws` |
| B2B / demo | - | archive pending | - | locale |

Sesijas **tokeni** glabājas HTTP-only sīkdatnēs (`provin_admin_session`, `provin_staff_session` u.c.) - ne klienta `localStorage`. Risks koncentrējas **melnrakstos un kešos**, kuros var nonākt **PII** (e-pasts, tālrunis, VIN, vārds) un **operatora saturs**.

## Atslēgu katalogs (statiskās un šabloni)

| Atslēga / šablons | API | Kas glabājas | Galvenais avots |
|-------------------|-----|--------------|-----------------|
| `provin_cookie_consent` | localStorage | `{ analytics, ads, updatedAt }` | `lib/cookie-consent.ts`, `components/CookieConsent.tsx` |
| `provin_pending_attr` | sessionStorage | UTM / landing pirms piekrišanas | `components/CookieConsent.tsx` |
| `provin_pending_done` | sessionStorage | vienreizējs karodziņš sesijā | `components/CookieConsent.tsx` |
| `provin_consent`, `provin_attr` | cookie | servera lasāma piekrišana / atribūcija | `components/CookieConsent.tsx` |
| `provin-site-theme` | localStorage + cookie | vienmēr `dark` | `lib/site-theme.ts`, `components/RootHtml.tsx` |
| `provin_ad_visit_done` | sessionStorage | reklāmas visit nosūtīts (tab) | `lib/ad-visit-client.ts` |
| `provin-risk-guide-view` | sessionStorage | skatījuma karodziņš | `components/home/HomeRiskAuditGuide.tsx` |
| `provin-blog-view:{slug}` | sessionStorage | bloga skatījums | `components/blog/BlogViewTracker.tsx` |
| `bf26-pop-b4` | localStorage | pēdējā BF popup laiks | `lib/promo/black-friday-hero.ts` |
| `azvin-demo-locale` | localStorage | demo locale | `lib/azvin-locale.ts` |
| `NEXT_LOCALE`, `B2B_LOCALE_COOKIE` | cookie | B2B valoda | `components/b2b/B2bLocaleSwitcher.tsx` |
| `admin_ws` | cookie | pēdējā PRO/IRISS izvēle | `components/admin/AdminSidebar.tsx` |
| `provin-admin-client-id` | localStorage | nejaušs ierīces ID | `lib/admin-workspace-client-signal.ts` |
| `provin-admin-opened-session-ids-v1` | localStorage | līdz 500 Checkout session ID | `lib/admin-opened-sessions.ts` |
| `provin-admin-opened-sessions-seeded-v1` | localStorage | seed karodziņš | `lib/admin-opened-sessions.ts` |
| `provin-admin-bg-jobs-v1` | localStorage | līdz 20 fona darbu atsauču | `lib/admin-bg-jobs-client.ts` |
| `provin-admin-search-recent` | localStorage | pēdējie meklēšanas vaicājumi | `lib/admin-global-search.ts` |
| `provin-admin-audit-complete-v1` | localStorage | „audit pabeigts” ID kopums | `lib/admin-audit-deadline-complete.ts` |
| `provin-admin-banner-cards-hidden` | localStorage | `0`/`1` | `components/admin/use-admin-banner-cards-hidden.ts` |
| `admin-sidebar-collapsed` | localStorage | sānjosla | `components/admin/AdminSidebar.tsx` |
| `provin-pro-home-view` | localStorage | režģis/saraksts | `components/admin/ProMobileMenuHome.tsx` |
| `provin-menu-v3-{pro\|iriss}` | localStorage | mobilā izvēlnes izkārtojums | `lib/admin-menu-layout.ts`, `MenuGrid.tsx` |
| `provin-admin-order-edits-v1-{sessionId}` | localStorage | **PII** order meta + `serverBase` | `AdminOrderDetailView.tsx`, `lib/admin-order-edits-persist.ts` |
| `provin-admin-consultation-edits-v1-{id}` | localStorage | konsultācijas lauki | `AdminConsultationDetailView.tsx` |
| `provin-admin-workspace-v3-{sessionId}` | localStorage | **liels** darba zonas JSON | `OrderDetailWorkspace.tsx` |
| `provin-admin-workspace-backup-v1-{sessionId}` | localStorage | līdz 20 rezerves momentuzņēmumi | `OrderDetailWorkspace.tsx` |
| `provin-admin-workspace-v2-{sessionId}` | localStorage | legacy (migrācija) | `OrderDetailWorkspace.tsx` |
| `provin-admin-internal-v1-{sessionId}` | localStorage | legacy komentārs | `OrderDetailWorkspace.tsx` |
| `provin-admin-local-restore-dismissed-{sessionId}` | localStorage | noraidītie restore (max 20) | `lib/admin-workspace-local-restore.ts` |
| `provin-admin-ui-accordion-v1-{sessionId}-{blockId}` | localStorage | sakļauts `0`/`1` | `AdminCollapsibleShell.tsx` |
| `provin-fact-check-dismissed:{sessionId}` | sessionStorage | faktu pārbaudes UI | `OrderDetailWorkspace.tsx` |
| `provin-admin-copilot-pos-v2` | localStorage | paneļa pozīcija | `AdminOrderCopilotPanel.tsx` |
| `provin-admin-copilot-chat-v1:{sessionId}` | localStorage | čata vēsture | `AdminOrderCopilotPanel.tsx` |
| `provin-vin-scan-history-v1` | localStorage | max 15 VIN | `lib/vin-scan/camera-vin.ts` |
| `provin-vin-scan-v2:{vin}` | localStorage | avota keša snapshot | `AdminVinScanPanel.tsx` |
| `provin:ecsdd-paid:{sessionId}` | localStorage | CSDD maksājuma pending | `AdminCsddPaidReportButton.tsx` |
| `provin-admin-portfolio-v1-{sessionId}` | localStorage | legacy portfolio (migrē uz IDB) | `lib/admin-portfolio-idb.ts` |
| **IDB** `provin-admin` / store `portfolioBySession` | IndexedDB | portfeļa faili (ArrayBuffer) | `lib/admin-portfolio-idb.ts` |
| **IDB** `provin-autoparks-v2` / `scan-queue` | IndexedDB | bezsaistes skenējumu rinda | `scan-queue.ts` |
| `iriss-order-backup:{id}` | localStorage | IRISS pasūtījuma kopija (max ~1.5M chars) | `lib/iriss-order-save-status.ts` |
| `iriss-draft-handoff:{id}` | sessionStorage | TTL 60s starp lapām | `lib/iriss-pasutijumi-draft-handoff.ts` |
| `iriss-offer-draft:{orderId\|new}` | localStorage | piedāvājuma melnraksts | `IrissOfferForm.tsx`, `hooks/useFormDraftAutosave.ts` |
| `iriss-pd-backup:{id}` | localStorage | piedāvājuma detaļas melnraksts | `PiedavajumsDetail.tsx` |
| `iriss-order-sort-v1` | localStorage | kārtošana | `IrissOrderSortSelect.tsx` |
| `iriss-list-dataset` | localStorage | `scan`/`main` datu kopa | `IrissSludinajumiListClient.tsx` |
| `provin-iriss-list-v4` (+ legacy v1-v3) | localStorage | listings UI, izmaksas, filtri | `lib/iriss-listings-operator-prefs.ts` |
| `provin-iriss-list-sort` | localStorage | kārtošana (migrē uz v4) | `lib/iriss-listings-list-view.ts` |
| `iriss-pasutijumi-list-*-v*` | localStorage | saraksta filtri | `lib/iriss-pasutijumi-status-filter.ts` |
| `iriss.logistics.*` | localStorage | karte, duplex, panelis | `IrissLogistikaClient.tsx`, `lib/iriss-logistics-cabinet.ts` |
| `iriss-waybill-saruna-seen` | localStorage | pavadzīmju sarunu lasīšana | `lib/iriss-waybill-saruna.ts` |
| `provin.partner.archive.pending` | sessionStorage | max 20 B2B rindas | `lib/b2b-partner-archive-rows.ts` |
| `provin-userscript-version` | sessionStorage | userscript versija | `lib/provin-userscript-presence.ts` |
| `admin-badge:{url}` | sessionStorage | žetonu skaitu kešs | `components/admin/AdminSidebar.tsx` |
| `provin-admin-orders-flash` | sessionStorage | vienreizējs flash 60s | `lib/admin-orders-list-flash.ts` |
| `provin-admin-dark` | localStorage | tumšā admin tēma (legacy) | `AdminOrderDetailView.tsx` |

Dinamiskās atslēgas bez šablona dokumentācijas: skatīt TSV.

## Kritēriju novērtējums (īsumā)

| # | Kritērijs | Secinājums |
|---|-----------|------------|
| 1 | PII / tokeni pārlūkā | **Risks:** order-edits, workspace, IRISS backup, copilot, CSDD pending; **OK:** sesijas tokeni HTTP-only |
| 2 | try/catch / SSR | Labi: `form-draft-storage`, `admin-opened-sessions`, daudzi `useEffect`; daļai tiešā `localStorage` bez apvalka |
| 3 | JSON.parse / migrācija | Labi: `lib/admin-order-edits-persist`, `iriss-order-save-status`, `cookie-consent`; vājāk: daži komponenti (skat. CS-008, CS-009) |
| 4 | Atslēgu sadursmes | Prefixi galvenokārt šķirti (`provin-*`, `iriss-*`, `provin-iriss-*`); `admin_ws` kopīgs PRO/IRISS apzināti |
| 5 | Iztīrīšana pēc logout / pasūtījuma | **Trūkums:** logout neattīra krātuvi; daļai pasūtījumu `removeItem` tikai konkrētām atslēgām / kļūdas gadījumā |
| 6 | Hidrācija | Labi: `MenuGrid` (`useBeforePaintEffect`), `IrissLogistikaCabinet` (komentārs + `useEffect`); jāpārbauda atsevišķi lasītāji renderā |
| 7 | Bezgalīga augšana | Dažiem limiti (opened sessions 500, bg-jobs 20, backup 20, VIN history 15); **nav** globāla limita per-session workspace/vin-scan kešam |

## Atradumi un prioritātes

| ID | P | Apraksts | Ieteikums |
|----|---|----------|-----------|
| CS-001 | **P1** | `provin-admin-order-edits-v1-*` satur klienta PII | Politika: dzēst pēc pasūtījuma nosūtīšanas / ar TTL; kopīgās ierīcēs brīdinājums. **Lēmums Claude/Nils** |
| CS-002 | **P1** | `provin-admin-workspace-v3-*` un backup glabā pilnu audita saturu | Explicit cleanup API; IDB portfolio tīrīšana; serveris kanons pēc nosūtīšanas. **Lēmums Claude/Nils** |
| CS-003 | **P1** | `iriss-order-backup:*`, `iriss-pd-backup:*` | Pēc veiksmīgas saglabāšanas dzēst (daļēji jau ir); logout bulk wipe IRISS prefix |
| CS-004 | **P1** | Logout tikai HTTP-only sesiju | Pievienot klienta `clearClientStorageOnLogout()` ar allowlist (prefs) / denylist (melnraksti). **Lēmums Claude/Nils** |
| CS-005 | **P1** | Copilot čats lokāli | Nesaglabāt pilnu čatu vai šifrēt / īsāks TTL; **Lēmums Claude/Nils** |
| CS-006 | P2 | `provin-vin-scan-v2:{vin}` | LRU + max izmērs; TTL (piem. 7 d) |
| CS-007 | P2 | Per-session atslēgu uzkrāšanās | Inventarizēt atvērtos pasūtījumus; evict vecākos pēc skaita vai vecuma |
| CS-008 | P2 | Konsultācijas backup `JSON.parse` | Izmantot kopīgu envelope parseri kā `form-draft-storage` |
| CS-009 | P2 | Copilot `JSON.parse` | Tipa guards + versijas lauks |
| CS-010 | P2 | `provin:ecsdd-paid:*` | Sensitīvs stāvoklis - īsāks TTL; dzēst pie `done`/`error` |
| CS-011 | P2 | IndexedDB bez logout wipe | `idbDeletePortfolio` + scan-queue purge helper |
| CS-012 | P2 | `admin-badge:*` kešs | Versijas lauks invalidācijai |
| CS-013 | P3 | UI prefs pēc logout | Pieņemami atstāt; dokumentēt allowlist |
| CS-014 | P3 | `provin-admin-client-id` | Nav PII; opcija rotēt reizi mēnesī |
| CS-015 | P3 | BF popup atslēga | Dokumentēt; noņemt pēc kampaņas |
| CS-016 | P3 | Publiskais sessionStorage | Apzināti; nav PII |
| CS-017 | P3 | Prefixu sajaukums | Vienots nosaukumu reģistrs `lib/client-storage-keys.ts` (nākamais solis) |
| CS-018 | P3 | `AdminOrdersTable` mass read | Kešot parse rezultātu vai lasīt tikai redzamajām rindām |

**Reģistrs testos:** `lib/client-storage-audit.test.ts` (`CLIENT_STORAGE_KNOWN_DEBT_COUNT = 11`).

## Atradumu statuss pēc 2. soļa

| ID | Statuss |
|----|---------|
| CS-005 Copilot čats | Atrisināts keša ziņā: serveris (`admin-copilot-chat-store`); logout dzēš lokālo kešu |
| CS-006 VIN SCAN kešs | Limits + TTL `local-snapshot-cache.ts` |
| CS-008, CS-009 | Validēts parse caur palīgiem |
| CS-012 Badge kešs | `admin-badge:` ar shēmas versiju sidebar |
| CS-004 | Daļēji: kešs tīrās; melnraksti - `it.todo` |
| CS-001-003, CS-007, CS-010, CS-011, CS-013-015, CS-018 | Joprojām `it.todo` |

## Nākamie soļi (ārpus šī PR)

1. Produkta lēmumi (P1 rindas ar „Lēmums Claude/Nils”).
2. Kopīgs `safeClientStorage` modulis (get/set/remove + quota).
3. Logout un „pasūtījums nosūtīts” hooks ar centralizētu tīrīšanu.
4. Periodisks audits: CI salīdzina `CLIENT_STORAGE_KNOWN_DEBT_COUNT` ar `it.todo` skaitu.

## Ko šis solis nemaina

- Nav izmaiņu produkta uzvedībā, UI, PDF vai atkarībām.
- Nav merge / deploy.