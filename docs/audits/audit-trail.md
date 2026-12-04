# Admin darbību žurnāla audits (PROVIN + IRISS)

**Datums:** 2025-12-04  
**Apjoms:** 1. solis - inventarizācija; **2. solis** - droši labojumi (bez shēmas migrācijām, esošie ieraksti netiek pārrakstīti).

### 2. solis - izdarīts (2025-12-04)

| ID | Statuss | Izmaiņa |
|----|---------|---------|
| AT-005 | Daļēji labots | Jaunos `admin-change-history` ierakstos opcionāls `actorId` (`env-admin` / staff `usr_*`); `lib/admin-change-actor.ts` |
| AT-008 | Daļēji labots | Jaunos **diff** maskē `lib/audit-trail-sanitize.ts`; `snapshot` pilns PII atjaunošanai (AT-008b atvērts) |
| AT-009 | Daļēji labots | Jaunos staff audit `meta.email` maskēts; IP/kopdokuments (AT-009b atvērts) |
| AT-011 | Labots | `auditTime` / dienu grupas `Europe/Riga` caur `formatAdminChangeWhen` |
| AT-017 | Daļēji labots | `waybill_result` `meta.executor` + `requestedBy` |
| AT-021 | Daļēji labots | `admin_attempt` staff žurnālam; Stripe atmaksas kļūda + login `meta.ok: false` |

**Atvērtie parādi:** `AUDIT_TRAIL_KNOWN_DEBT_COUNT = 16` (`lib/audit-trail-audit.test.ts`).

## Kopsavilkums

PROVIN un IRISS šobrīd izmanto **vairākus paralelus** reģistrēšanas mehānismus, nevienu vienotu „audit trail”:

| Mehānisms | Kas | Glabāšana |
|-----------|-----|----------|
| `admin-change-history` | IRISS pasūtījums, piedāvājumi, pavadzīmes, listing, B2B demo pasūtījums | Blob/FS `admin-change-history/...` |
| `appendStaffAudit` | IRISS darbinieki, login, pavadzīmes pieprasījumi, loģistika | Blob `iriss-staff/access.json` |
| `order-client-marks` | Dīlera/AUDITS sūtījumi uz klientu | Pasūtījuma melnraksts |
| `dealer-check.deliveries` | Dīlera datu piegāde Autoparks/e-pasts | Dealer-check ieraksts |
| `b2b-wallet.txns` | Maka kustības (topup, purchase, refund, adjust) | Partnera maka JSON |
| `dealer-data-job.refund` | Stripe/B2B atmaksa „datu nav” | Job JSON |
| `audit_complete/*` | PROVIN „Izpildīts” | Atsevišķs flags fails |
| `statusHistory` (IRISS) | Pasūtījuma statusa vēsture ierakstā | Pasūtījuma JSON |

**Nav:** vienotas PROVIN admin darbību vēstures (workspace, avotu ielāde, partnera cenas, atmaksa, slēdži).

Laiki: glabāšana - ISO UTC. Attēlošana - `Europe/Riga` (`formatAdminChangeWhen`, staff `auditTime` un dienu grupas).

---

## Atradumi

### AT-001 - PROVIN pasūtījuma admin darbi bez centrālā žurnāla

| | |
|---|---|
| **Vieta** | `lib/admin-order-draft-store.ts` (kopumā); meklējot `recordAdminChangeHistory` - **nav** PROVIN `sessionId` konteksta |
| **Scenārijs** | Operators maina VIN, komentārus, avotu blokus, iekšējo piezīmi, klienta laukus. |
| **Risks** | Nevar atjaunot „kas/kad/ko” vienā vietā; strīdi, regulatora jautājumi, iekšējā atbildība. |
| **Ieteikums** | Definēt `pro-order` (vai ekv.) `AdminChangeHistoryKind` vai atsevišķu append-only žurnālu uz `sessionId`. **lēmums Claude/Nils:** obligātie lauki un segums. |

### AT-002 - PROVIN „Izpildīts“ / termiņa statuss bez aktora

| | |
|---|---|
| **Vieta** | `lib/admin-audit-complete-store.ts:108-109`, `app/api/admin/audit-deadline-complete/route.ts:44-63` |
| **Scenārijs** | Admin ieslēdz/izslēdz „Izpildīts” (`setAuditDeadlineComplete`). |
| **Risks** | Zināms tikai `at`, ne kas nospieda (env admin vs staff). Automātiski pēc sūtīšanas (`notify-report-ready-handler.ts:548`) arī bez aktora. |
| **Ieteikums** | Flag failā vai blakus žurnālam: `by`, `source` (`manual` / `notify`). **lēmums Claude/Nils.** |

### AT-003 - Atskaites nosūtīšana klientam - lokāls žurnāls, ne audit trail

| | |
|---|---|
| **Vieta** | `lib/order-client-marks.ts:39-61`, `lib/notify-report-ready-handler.ts:605-630` |
| **Scenārijs** | AUDITS/dīlera „Sūtīt atskaiti/e-pastu”. |
| **Risks** | Žurnāls ir pasūtījuma atzīmēs, bez operatora id; nav meklēšanas pa visiem sūtījumiem; nav saites ar staff audit. |
| **Ieteikums** | Pievienot `by` (staff id vai `env-admin`) un/vai centralizēts append-only sūtījumu žurnāls. **lēmums Claude/Nils:** vai pietiek ar paplašinātu `AuditSendRecord`. |

### AT-004 - Sūtījumu žurnāla ieraksts var neizdoties pēc veiksmīga e-pasta

| | |
|---|---|
| **Vieta** | `lib/order-client-marks-store.ts:146-167`, `lib/notify-report-ready-handler.ts:455-490` |
| **Scenārijs** | E-pasts nosūtīts (`sendReportReadyEmail` OK), bet `recordAuditSendOnServer` met kļūdu. |
| **Risks** | Admin redz „nosūtīts”, bet žurnālā nav rindas (atbilstības audits). |
| **Ieteikums** | Vai nu tranzakcijas semantika (vispirms queue + status `pending/sent`), vai kļūdu atgriešana klientam, ja ieraksts neizdevās. |

### AT-005 - PROVIN env adminaktors bez stabila id

**Statuss (2. solis):** daļēji labots - jaunos ierakstos `actorId`; `by` joprojām displeja vārds.

| | |
|---|---|
| **Vieta** | `lib/admin-change-actor.ts`, `lib/iriss-pasutijumi-store.ts`, `lib/admin-change-history.ts` |
| **Scenārijs** | IRISS saglabāšana ar `adminActorLabel()` = `ADMIN_USERNAME`, ne `ENV_ADMIN_USER_ID`. |
| **Risks** | Pārdēvēts lietotājvārds = „cits” operators vēsturē; nav mapējams uz staff/extra kontiem. |
| **Ieteikums** | Vēsturē glabāt `actorId` + opciju `displayName`; env admin - `env-admin` konstante. |

### AT-006 - Izmaiņu žurnāls tehniski nav append-only Blob līmenī

| | |
|---|---|
| **Vieta** | `lib/admin-change-history-store.ts:107-118` |
| **Scenārijs** | Katrs ieraksts nolasa visu JSON, pievieno `entries`, pārraksta ar `put(..., allowOverwrite: true)`. |
| **Risks** | Race vai administratīva Blob darbība var teoretiski zaudēt vēsturi (praksē CAS reti, bet nav WORM). |
| **Ieteikums** | JSONL pa ierakstiem vai append-only struktūra; `allowOverwrite: false` + CAS. **lēmums Claude/Nils:** glabāšanas forma. |

### AT-007 - Change-history apgriešana pie 50 ierakstiem

| | |
|---|---|
| **Vieta** | `lib/admin-change-history.ts:24-25`, `409` |
| **Scenārijs** | Ilgstoši rediģēts IRISS pasūtījums vai piedāvājums. |
| **Risks** | Vecākie difi un `snapshot` bez atjaunošanas izzūd. |
| **Ieteikums** | Palielināt limitu, arhivēt vecākos Blob, vai glabāt tikai diff bez pilna snapshot pēc N. **lēmums Claude/Nils:** cik ilgi un cik ierakstu. |

### AT-008 - Sensitīvie klienta dati change-history difos un snapshot

**Statuss (2. solis):** AT-008a labots (jauni **diff** maskēti); AT-008b atvērts (`snapshot` pilns PII atjaunošanai).

| | |
|---|---|
| **Vieta** | `lib/audit-trail-sanitize.ts`, `lib/admin-change-history.ts` (`appendAdminChangeHistory`) |
| **Scenārijs** | Saglabā IRISS pasūtījumu ar `phone`, `email`, `vin` (līdz `ADMIN_CHANGE_VALUE_MAX` 8000). |
| **Risks** | Pilns tālrunis/e-pasts Blob privātajā žurnālā; piekļuve admin = visa vēsture. |
| **Ieteikums** | Maskēt `phone`/`email` diffos; VIN tikai pēdējās zīmes žurnālam (kā relejos). **lēmums Claude/Nils:** maskēšanas līmenis. |

### AT-009 - Staff audit: PII un mutējams kopdokuments

**Statuss (2. solis):** AT-009a labots (jaunu ierakstu `meta.email`); AT-009b atvērts (IP, atsevišķs žurnāls).

| | |
|---|---|
| **Vieta** | `lib/staff-store.ts` (`sanitizeStaffAuditMeta`) |
| **Scenārijs** | Uzaicinājums, login, lomu maiņa - žurnāls masīvā `audit` blakus lietotājiem/parolēm (hash). |
| **Risks** | `meta.email`, `ip`, `userAgent`; dokuments pārrakstāms; nav atsevišķa nemaināma žurnāla. |
| **Ieteikums** | Atsevišķs audit JSONL; meta bez pilna e-pasta (tikai `userId`). **lēmums Claude/Nils:** IP glabāšana. |

### AT-010 - Staff audit apjoms 3000 ieraksti

| | |
|---|---|
| **Vieta** | `lib/staff-store.ts:31`, `130` |
| **Scenārijs** | Ilgtermiņa produkcija, daudz pavadzīmju un login. |
| **Risks** | Vecie notikumi pazūd bez arhīva. |
| **Ieteikums** | Rotācija uz mēneša JSONL vai Blob arhīvu. **lēmums Claude/Nils:** retention. |

### AT-011 - Staff žurnāla laiks UI bez Europe/Riga

**Statuss (2. solis):** labots.

| | |
|---|---|
| **Vieta** | `lib/iriss-staff-audit-days.ts` |
| **Scenārijs** | Darbinieku žurnāls adminā - grupēšana un `HH:MM` pēc servera/Vercel TZ. |
| **Risks** | Atšķirība no Rīgas laika (sezonas, DST); „vakardienas 21:45” problēma tik daļēji risināta. |
| **Ieteikums** | Tāpat kā `formatAdminChangeWhen` - `Intl` ar `Europe/Riga` attēlošanai. |

### AT-012 - B2B partnera dati, cenas, statuss, dzēšana - bez audit trail

| | |
|---|---|
| **Vieta** | `app/api/admin/partners/[id]/route.ts:27-78`, `app/api/admin/partners/[id]/wallet/route.ts:51-112` |
| **Scenārijs** | Maina partnera cenas, `walletPrices`, `hidden`, statusu, dzēš kontu un maku. |
| **Risks** | Nav „kas mainīja cenu no X uz Y”. |
| **Ieteikums** | `appendStaffAudit` vai partnera `change-history`. **lēmums Claude/Nils.** |

### AT-013 - B2B maka manuālā korekcija bez admin actor id

| | |
|---|---|
| **Vieta** | `app/api/admin/partners/[id]/wallet/route.ts:115-157`, `lib/b2b-wallet.ts:613-621` |
| **Scenārijs** | POST adjust ar summu un piezīmi. |
| **Risks** | `B2bWalletTxn` satur `note`, bet ne `by`/`adminId`; nevar pierādīt operatoru. |
| **Ieteikums** | Paplašināt txn ar `actorId`; PATCH/POST route izsauc ar sesijas aktoru. |

### AT-014 - Atmaksa/refund ārpus vienotā žurnāla

| | |
|---|---|
| **Vieta** | `app/api/admin/dealer-data/refund/route.ts:462-468`, `lib/dealer-data-job` tipi |
| **Scenārijs** | Stripe atmaksa „datu nav”, B2B maka atgriešana. |
| **Risks** | `by: "admin"` hardcoded; nav staff audit; meklēšana pa partneri/laiku apgrūtināta. |
| **Ieteikums** | `appendStaffAudit` + strukturēts refund žurnāls (sessionId, amount, stripeRefundId, actor). **lēmums Claude/Nils.** |

### AT-015 - B2B demo pasūtījuma dzēšana bez vēstures

| | |
|---|---|
| **Vieta** | `lib/b2b-demo-store.ts:604-617` |
| **Scenārijs** | `deleteB2bDemoTenantOrder` - ieraksts dzēsts, `rememberB2bOrderHistory` netiek saukts. |
| **Risks** | Arhīva/iemesla nav change-history. |
| **Ieteikums** | Pirms dzēšanas `recordAdminChangeHistory` ar `action` vai tombstone ieraksts. |

### AT-016 - Maksas avotu ielāde un fona darbi bez operatora žurnāla

| | |
|---|---|
| **Vieta** | `lib/admin-bg-jobs-source-ingest.ts`, `app/api/admin/bg-jobs/route.ts`, `app/api/admin/sources/*` |
| **Scenārijs** | OneAuto, ASV, Speckr, PDF parse, CSDD paid auto u.c. |
| **Risks** | Nav centralizēta atbildības ķēdes (kas palaida, kad, cik maksāja) - tikai job statuss/logi. |
| **Ieteikums** | Pasūtījuma līmeņa `source_ingest` audit ar actor (admin/cron id). **lēmums Claude/Nils:** vai日志 pietiek ar job JSON. |

### AT-017 - Pavadzīmes rezultāts auditā - pieprasītājs, ne izpildītājs

**Statuss (2. solis):** daļēji labots - `meta.executor`, `meta.requestedBy`; `userId` vēl pieprasītājs.

| | |
|---|---|
| **Vieta** | `lib/iriss-waybill-requests-store.ts` (`waybill_result`) |
| **Scenārijs** | Aivars/cron izdod vai kļūdina pavadzīmi; `waybill_result` `userId: result.createdBy`. |
| **Risks** | Cron/aģents izskatās kā klients/darbinieks, kas iesniedza pieprasījumu. |
| **Ieteikums** | `meta.executor` (`aivars`, `relay`, `system`) un atsevišķs `requestedBy`. |

### AT-018 - IRISS pasūtījuma mīkstā dzēšana nav change-history

| | |
|---|---|
| **Vieta** | `lib/iriss-pasutijumi-audit-fields.ts:236-241`; `snapshotIrissOrder` - nav `deletedAt` (`lib/admin-change-history.ts`) |
| **Scenārijs** | Operators arhivē/dzēs pasūtījumu (`deletedAt`). |
| **Risks** | „Vēsture” UI nerāda dzēšanu/atjaunošanu kā lauka maiņu. |
| **Ieteikums** | Pievienot `deletedAt` snapshot/diff vai atsevišķs audit action `delete`. |

### AT-019 - Dīlera dati / Autoparks piegāde - lokāls žurnāls

| | |
|---|---|
| **Vieta** | `lib/dealer-check-store.ts:491-500`, `lib/dealer-check-delivery.ts` |
| **Scenārijs** | Piegāde uz Autoparks vai e-pastu pēc „check” sagatavošanas. |
| **Risks** | `deliveries[]` bez `by`; nav saites ar staff audit. |
| **Ieteikums** | `DealerCheckDelivery.by` + staff id; neveiksmes (409) arī žurnālā kā `failed`. |

### AT-020 - Slēdži un vides iestatījumi bez admin audit

| | |
|---|---|
| **Vieta** | Feature flags (`lib/feature-flags-v2.ts` u.c.) - izmaiņas caur env/Vercel, ne admin API ar žurnālu |
| **Scenārijs** | TECH_RISK_V2, TRAINING_V2 u.c. ieslēgšana produkcijā. |
| **Risks** | Nav „kas ieslēdza un kad” produktā (tikai deploy vēsture). |
| **Ieteikums** | Ja slēdži kad būs admin UI - obligāts audit. **lēmums Claude/Nils:** vai deploy log pietiek. |

### AT-021 - Neveiksmīgas darbības netiek reģistrētas kā veiksmīgas (pozitīvs), bet trūkst failure audit

**Statuss (2. solis):** daļēji labots - `admin_attempt` + dīlera atmaksas Stripe kļūda; nav pilna centrālā failure žurnāla.

| | |
|---|---|
| **Vieta** | `lib/admin-audit-attempt.ts`, `app/api/admin/dealer-data/refund/route.ts`, `app/api/admin/login/route.ts` |
| **Scenārijs** | Atmaksa vai e-pasts neizdodas - API 5xx, žurnālā nav „success”. |
| **Risks** | Nav centrālā „mēģinājumu” žurnāla (tikai servera `console`); grūti auditēt atkārtotus mēģinājumus. |
| **Ieteikums** | Opcionāls `admin_action_attempt` ar `ok: false` (bez sensitīviem datiem). **lēmums Claude/Nils.** |

### AT-022 - IRISS/B2B demo: statusa maiņa daļēji reģistrēta (pozitīvs paraugs)

| | |
|---|---|
| **Vieta** | `lib/admin-change-history.ts:163-164`, `lib/iriss-pasutijumi-audit-fields.ts` (`statusHistory`); `lib/b2b-demo-store.ts:561-579` |
| **Scenārijs** | `listStatus` / B2B `status` mainās. |
| **Risks** | Dublēšanās (`statusHistory` + change-history); PROVIN analogs trūkst (sk. AT-001). |
| **Ieteikums** | PROVIN līdzināt; IRISS saglabāt vienu kanonisku avotu vēsturei UI. **lēmums Claude/Nils.** |

---

## Ko obligāti reģistrēt un cik ilgi glabāt

Šīs tabulas ailes **nav** implementētas - tikai priekš lēmuma:

| Darbība | Ieteicams minimums | Retention (orientējoši) | lēmums |
|---------|-------------------|-------------------------|--------|
| Login / lockout | jā (staff audit) | 12-24 mēn. | Claude/Nils |
| PROVIN workspace saglabāšana | jā | pasūtījuma dzīve + 3 g. | Claude/Nils |
| Klientam nosūtīta atskaite | jā + actor | 5+ g. | Claude/Nils |
| Atmaksa / maka korekcija | jā + actor | 7+ g. (grāmatvedība) | Claude/Nils |
| Partnera cenas | jā | 3 g. | Claude/Nils |
| Maksas avota ielāde | jā (session + avots) | 12 mēn. | Claude/Nils |
| Pavadzīme / CSDD darbība | jā (staff audit paplašināt) | 5 g. | Claude/Nils |

---

## Nākamais solis (ārpus šī PR)

1. Vienots `AdminAction` tipu katalogs un viena write API.  
2. Tests katram AT ar `it` (nevis `it.todo`) pēc labojumiem.  
3. Retention un maskēšana pēc tabulas lēmumiem.