# Datu noturības un atjaunošanas audits (PROVIN)

Tikai koda un konfigurācijas pārbaude (2026-12). Produkcijas API netika izsaukti. Detalizēts pasūtījumu backup joprojām ir [backup-restore.md](./backup-restore.md).

## Kopsavilkums

| Joma | Secinājums |
| --- | --- |
| Primārā datu bāze | **Nav** Neon/Postgres/Prisma. Noturība = **Vercel Blob** (+ Stripe maksājumiem). |
| Nakts backup | Cron `admin-drafts-daily-backup` → Blob `admin-daily-backups/YYYY-MM-DD.json` (tikai JSON). |
| Ārpus Blob | `npm run admin:backup-full` (Dropbox, binārie), Stripe Dashboard. |
| Drošā uzvedība | `createJsonDocStore`, `compareAndSwap`, pasūtījumu melnrakstu `ifMatch`, atjaunošanas skripts bez pārrakstīšanas dzīvajām mapēm. |
| Zināmais parāds | `DATA_DURABILITY_KNOWN_DEBT_COUNT` = **15** (5× P1, 10× P2) → `lib/data-durability-known-debt.ts`, testi `lib/data-durability-audit.test.ts`. |

## Krātuves inventarizācija

| Krātuve | Kas glabājas | Vienīgā kopija? | Backup / eksports | TTL / auto dzēšana | Risks | Ieteikums |
| --- | --- | --- | --- | --- | --- | --- |
| **Vercel Blob** | PRO pasūtījumu melnraksti (`admin-order-drafts/`), manuālie pasūtījumi, rēķini PDF, avotu PDF/foto, upsell, audit karogi, IRISS pasūtījumi/pavadzīmes/SCAN, B2B partneri un kredīti, IRISS staff (`iriss-staff/`), loģistika, waybill pieprasījumi, VIN SCAN kešs, blogi, statistika | Produkcijā **jā** (bez ārpus-Vercel kopijas) | Nakts JSON snapshot; `admin:backup-full`; `admin-orders-backup` eksports; IRISS per-id Blob backupi | Daļai kešu TTL (VIN SCAN u.c.); revīziju apgriešana melnrakstos | Blob konta zudums = gandrīz viss PRO/IRISS | Uzturēt `ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB=1` + regulārs `admin:backup-full` ārpus Vercel |
| **Lokāli `.data/`** | Dev un dažu skriptu dati: `admin-order-drafts`, `iriss-*`, `b2b-*`, `daily-admin-draft-backups`, eval paraugi | Lokāli **jā**; produkcijā parasti nav autoritatīvs | Dienas mapes `daily-admin-draft-backups/`; `iriss-pasutijumi-backups/` | Atkarīgs no skripta (retention FS backup ~12 mapes) | Tikai dev mašīna | Neskatīties uz `.data` kā uz prod avotu |
| **Vercel `/tmp`** | Konsultāciju foto/revīzijas (JSON iet uz Blob, ja `BLOB_READ_WRITE_TOKEN`) | Uz instanci foto **jā** | Nav noturīga JSON, ja Blob nav | Aukstais starts dzēš `/tmp` | Zaudēti konsultāciju foto bez Blob | Uzturēt Blob produkcijā |
| **Upstash / Vercel KV** | Rate limit (`provin:rl:*`); CSP dienas skaitītāji (ja Redis konfigurēts) | **Nē** biznesa datiem | Nav | CSP: `EXPIRE` ~14 d.; rate limit logs | Tukšošana = atjaunoti limiti, ne pasūtījumi | OK kā palīgkrātuve |
| **Stripe** | Apmaksas Checkout sesijas, klientu e-pasts, VIN metadatos | Maksājumu **patiesība** | Stripe Dashboard eksports | Stripe politika | Nav PRO darba vietas | Salīdzināt atjaunošanu ar Stripe pēc incidenta |
| **Dropbox** | `admin:backup-full` arhīvi; pasūtījumu mapes (`order_dropbox`); autoparka STOCK `doc/` | **Nē** (opcija) | Manuāls `npm run admin:backup-full` | Nav automātiska | Bez rutīnas dati tikai Blob | Definēt periodisku backup-full |
| **Neon / Postgres** | Netiek lietots | - | - | - | - | Nav vajadzīgs šim auditam |
| **Sīkdatnes** | Admin/B2B/staff sesiju tokeni; piekrišana; Meta atribūcija | **Nē** | - | Sesiju TTL | Nav datu avots | - |
| **localStorage / sessionStorage** | Admin darba vietas rezerve, UI preferences, partneru arhīva rinda | **Nē** (palīgs) | Servera Blob | Pārlūka dzēšana | Klienta incidenti | Saglabāt uz serveri pirms aizvēršanas |
| **Git `data/`** | Dīlera KB baseline, statiski reference | Baseline **jā** repo | PR caur `dealer-coverage-refresh` | - | Nav pasūtījumu | - |

## Bīstamās operācijas (kopsavilkums)

| Modelis | Piemēri | Aizsardzība šodien | Parāds |
| --- | --- | --- | --- |
| **read-modify-write + `allowOverwrite: true`** | `invoice-counter.ts`, `business-poga-stats-store.ts`, `csp-report-store.ts` (Blob), `iriss-pasutijumi-store.ts`, blogi, daudzi stats | Dažos gadījumos komentārs „aptuvens skaits”; IRISS - backup pirms rakstīšanas | P1/P2 saraksts testos |
| **`putBlobBodyIfMatch` / `createJsonDocStore`** | Staff, B2B partneri, waybill requests, stripe webhook dedupe, admin bg jobs | CAS līdz 6 mēģinājumiem | Izmantot vairāk kritiskiem skaitītājiem |
| **`del` bez soft delete** | Avotu foto, quick-eval, pavadzīmju PDF, VIN kešs | Lietotāja apstiprinājums UI dažviet; nav globāla atkritnes | Atjauno tikai no backup |
| **Masveida dzēšana** | `cleanup-waybill-requests.mjs` (tikai `--apply` + backup), revīziju trim | Skriptos dry-run un backup | Labs paraugs citiem |
| **Pasūtījumu PATCH** | `admin-order-draft-store.ts` | `expectedWorkspaceRevision`, `ifMatch`, revīziju vēsture | Apskatīt `admin-order-draft-store.safety.test.ts` |

## Atjaunošana

| Scenārijs | Kas paliek | Kas pazūd |
| --- | --- | --- |
| **Tukšots tikai KV/Redis** | Viss Blob, Stripe | Rate limit skaitītāji, CSP Redis daļa |
| **Tukšots Blob store** | Stripe maksājumi; Dropbox kopija (ja ir); git baseline | PRO/IRISS/B2B dati, nakts snapshot **kopā** ar dzīvajiem |
| **Zaudēts Vercel projekts** | Stripe; ārpus-Vercel backup | Viss Blob, env, `/tmp` |
| **Tikai nakts snapshot + Stripe** | JSON pasūtījumi, indeksi, kredīti, daļa IRISS | PDF, foto, izmaiņas pēc snapshot |

**Rīki (tikai lasīšana uz Blob produkcijā):**

- `node scripts/admin-daily-backup-restore.mjs --from-blob latest --load-env-local --verify-only`
- `node scripts/admin-daily-backup-restore.mjs --file <snapshot> --out .data/restore-tests/<ts>/`
- Dokumentācija: [backup-restore.md](./backup-restore.md)
- `scripts/admin-full-restore.mjs` (lokālais full backup)

**Produkcijas atjaunošana:** nav automatizēta; izolēta pārbaude, salīdzinājums ar Stripe, tad manuāla Blob augšupielāde ar Nila apstiprinājumu. Rēķinu skaitītāju **nedrīkst** samazināt zem jau izsniegtajiem numuriem.

## Atsauces kodā

- Drošs JSON dokuments: `lib/b2b-json-doc-store.ts`
- Blob CAS: `lib/blob-if-match-put.ts`, `lib/conditional-write.ts`
- Pasūtījumu drošība: `lib/admin-order-draft-store.ts`, `lib/admin-order-draft-store.safety.test.ts`
- Nakts backup: `lib/admin-drafts-daily-backup.ts`, `/api/cron/admin-drafts-daily-backup`
- Persistence health: `lib/admin-order-persistence-health.ts`
- Zināmais parāds: `lib/data-durability-known-debt.ts`