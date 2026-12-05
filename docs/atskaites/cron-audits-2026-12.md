# Cron darbu audits (2026-12)

Datums: 2026-12-04. Repo: PROVIN `main`. Vercel Cron grafiki ir **UTC**. Rīgas laiks šajā atskaitē: **zīmols (EET, UTC+2)**; vasarā (EEST, UTC+3) reālais pulkstenis būs par 1 h agrāks par tabulas Rīgas kolonnu, ja grafiku nemaina.

## Kopsavilkums

| Joma | Secinājums |
|------|------------|
| Handleri | `vercel.json` satur **25** cron ierakstus; katram ir `app/api/cron/.../route.ts`. Papildus ir **3** iekšējie handleri bez Vercel cron. |
| HTTP metode | Visi Vercel cron izmanto **GET**. Iekšējie `order-auto-intake` un `order-listing-history-retry` ir **POST** (Stripe webhook / fona atkārtots). |
| Auth | Kopīgs kanons: `lib/cron-bearer.ts` (`cronSecretGate`, `bearerMatchesAnySecret`). Vercel sūta `Authorization: Bearer <CRON_SECRET>`. Šajā PR salāgoti maršruti, kas agrāk bez headera atgrieza **403** nevis **401**. |
| Idempotence | E-pasti/push: `review-ask`, `unpaid-orders-remind`, `auction-archive-remind`, SLA brīdinājumi, termiņi u. c. lieto store/dedupe vai «vienreiz uz atslēgu» loģiku. CSDD auto: dienas limits + job stāvoklis. Dīlera sweep: `MAX_JOBS_PER_RUN = 1`. |
| Maksas avoti | Augstākais risks: `csdd-paid-auto`, `dealer-data-sweep` (OneAuto), `iriss-*` (relejs/Apify), `vin-scan-canary`, `izmaksas-snapshots` (tikai lasa API metrikas). |
| Labojumi šajā PR | `cronSecretGate` vairākos maršrutos; `iriss-marketplace-ttl` kļūdu logošana; testi `lib/cron-bearer.test.ts`, `lib/cron-routes-auth.test.ts`. Grafiki un biznesa loģika **nemainīta**. |

## Vercel cron (25)

Rīgas laiks = UTC + 2 h (zīmols). Kolonna «Risks» ir orientējoša (zema/vidēja/augsta).

| Ceļš | UTC schedule | Rīga (EET) | Handleris | Auth | Idempotence / ierobežojumi | maxDuration | Maksas / ārējie | Risks |
|------|--------------|------------|-----------|------|-----------------------------|-------------|-----------------|-------|
| `/api/cron/iriss-marketplace-auto` | `0,10,20,30 7 * * 1-6` | P-P 09:00-09:30 | GET | CRON_SECRET + ADMIN_IRISS_LISTINGS_CRON_SECRET; 401/403 | Auto-load ar izmaksu grāmatvedību; bez token skip | 300 (route+vercel) | Apify/actor, ja konfigurēts | Vidējs |
| `/api/cron/admin-drafts-daily-backup` | `0 2 * * *` | 04:00 | GET | `cronSecretGate` (+ backup secret) | Backup failu pārraksts pēc sagatave | 120 | Blob/FS | Zems |
| `/api/cron/iriss-listings-daily-sync` | `*/6 6,7,10,11,14,15 * * *` | ik 6 min norādītajās stundās (08-10, 12-13, 16-17) | GET | 401/403/503 | `skipped: not_target_hour` ārpus loga | 300 | Relejs, Openlane limits | Vidējs |
| `/api/cron/csdd-paid-auto` | `*/5 4-21 * * *` | ik 5 min 06:00-23:00 | GET | `cronSecretGate` (labots 401) | `CSDD_PAID_AUTO_ENABLED`, dienas max, viens sweep ~280 s | 300 route; nav `functions` ieraksta | CSDD maksas izziņa | **Augsts** |
| `/api/cron/dealer-data-sweep` | `*/5 * * * *` | ik 5 min | GET | 401/403 | 1 OneAuto darbs/palaidiens; retry grafiki | 300 | OneAuto, TheCarApi, Smart-ID sweep | **Augsts** |
| `/api/cron/quick-eval-cleanup` | `30 3 * * *` | 05:30 | GET | `cronSecretGate` (labots 401) | Dzēš tikai novecojušos quick-eval avotus | 120 route | Nē | Zems |
| `/api/cron/morning-summary` | `0 5,6 * * *` | 07:00 un 08:00 UTC trigeris; **sūta tikai Rīgas 08:00** | GET | `authorizeMorningSummaryCron` | Otra UTC stunda skip | 60 | SMTP, push | Vidējs (dublēts trigera stunda) |
| `/api/cron/vin-scan-canary` | `30 3 * * *` | 05:30 | GET | `authorizeMorningSummaryCron` | Canary + alert dedupe | 300 | Maksas VIN avoti (zelta VIN) | **Augsts** |
| `/api/cron/admin-audit-sla-warning` | `*/15 * * * *` | ik 15 min | GET | 401/403 | SLA brīdinājums ar store | 120 | SMTP/Telegram | Vidējs |
| `/api/cron/iriss-marketplace-ttl` | `20 3 * * *` | 05:20 | GET | `cronSecretGate` (labots 401, log) | Tīra TTL, bez jaunas ielādes | 60 route | Nē | Zems |
| `/api/cron/izmaksas-snapshots` | `0 3,4 * * *` | 05:00/06:00 trig; **refresh tikai Rīgas 06:00** | GET | `authorizeCostSnapshotCron` | Otrs trigera slots skip | 60 | Stripe, Vercel, Anthropic, Apify **read** | Vidējs |
| `/api/cron/review-ask` | `17 7-15 * * 1-5` | Darbdienās ~09:17-17:17 (stundas sākums + :17) | GET | `cronSecretGate` | `MAX_SENDS_PER_RUN`, review store | 60 route | SMTP klientam | Vidējs |
| `/api/cron/unpaid-orders-remind` | `0 7 * * *` | 09:00 | GET | `cronSecretGate` | Cron notify dedupe | 60 | Stripe list (read), push Nilam | Vidējs |
| `/api/cron/iriss-autoparks-registrs` | `40 4 * * *` | 06:40 | GET | `cronSecretGate` | `skipped`, ja fails nemainījies | **nav** `export const maxDuration` | Dropbox read | Zems |
| `/api/cron/contradiction-feedback-weekly` | `37 5 * * 1` | Pirmd. 07:37 | GET | `cronSecretGate` | Push `tag`, ja nav datu skip | 60 route | Nē | Zems |
| `/api/cron/termini-atgadinajumi` | `0 6 * * *` | 08:00 | GET | `cronSecretGate` | Kalendāra loģika `lib/termini` | 60 route | E-pasts | Vidējs |
| `/api/cron/iriss-waybill-reminders` | `*/15 * * * *` | ik 15 min | GET | `cronSecretGate` | Reminder stāvokļi | 60 route | Push | Vidējs |
| `/api/cron/iriss-offer-deadlines` | `*/15 * * * *` | ik 15 min | GET | 401/403 | Expiry run ar store | 60 route | Push/e-pasts | Vidējs |
| `/api/cron/vin-memory-sync` | `40 3 * * *` | 05:40 | GET | `cronSecretGate` (labots 401) | Raksta VIN atmiņu, nav e-pasta | 120 | Nē (datu agregācija) | Zems |
| `/api/cron/vin-memory-auction-ingest` | `*/10 0-4 * * *` | ik 10 min 02:00-06:50 | GET | `cronSecretGate` (labots 401) | Lapu limits env | 120 | Autobid GET, Openlane relejs limits | Vidējs |
| `/api/cron/vin-memory-lot-vins` | `3-59/5 0-4 * * *` | ik 5 min 02:03-06:59 | GET | `cronSecretGate` (labots 401) | `LISTINGS_LOTVIN_MAX_PER_DAY` | 300 | Releja lot-VIN | Vidējs |
| `/api/cron/business-poga-digest` | `15 5 * * *` | 07:15 | GET | 401/403 | Dienas digest | 60 route | SMTP | Zems |
| `/api/cron/auction-archive-remind` | `20 6 * * *` | 08:20 | GET | `cronSecretGate` | Vienreiz uz piedāvājumu | 60 route | SMTP/push | Vidējs |
| `/api/cron/dealer-coverage-refresh` | `23 2 1 * *` | Mēneša 1., 04:23 | GET | `cronSecretGate` (labots 401) | Pārraksta KB Blob | 300 route; nav vercel `functions` | Nē | Zems |
| `/api/cron/vin-model-learn` | `10 4 * * 0` | Svētd. 06:10 | GET | `cronSecretGate` (labots 401) | Learned JSON | 120 route | Nē | Zems |

## Handleri bez Vercel cron

| Ceļš | Metode | Izaugsme | Auth | Piezīmes |
|------|--------|----------|------|----------|
| `/api/cron/order-auto-intake` | POST | Stripe webhook pēc apmaksas | `orderAutoIntakeRouteGate` | Nav idempotents globāli; session-scoped fona darbs `after()` |
| `/api/cron/order-listing-history-retry` | POST | Webhook retry sludinājuma vēsturei | `listingHistoryRetryRouteGate` | Limited retries lib |
| `/api/cron/contradiction-dismissed-digest` | GET | Manuāls/plānots lasījums | `cronSecretGate` | Tikai read, bez sūtīšanas |

## Auth (pirms un pēc labojumiem)

| Modelis | Maršruti |
|---------|----------|
| `cronSecretGate` | review-ask, unpaid, termini, waybill, auction-archive, drafts backup, contradiction-*, iriss-autoparks, utt. |
| `authorizeMorningSummaryCron` / `authorizeCostSnapshotCron` | morning-summary, vin-scan-canary, izmaksas-snapshots |
| Lokāls `isAuthorized` (401/403/503) | dealer-data-sweep, iriss-listings-daily-sync, iriss-marketplace-auto, admin-audit-sla, business-poga, iriss-offer-deadlines |
| **Labots šajā PR** uz `cronSecretGate` | quick-eval-cleanup, csdd-paid-auto, dealer-coverage-refresh, vin-memory-*, iriss-marketplace-ttl (+ `console.error`) |

**503 `missing_cron_secret`**: ja env nav iestatīts, tas nav 401 (apzināti, lai atšķirtu konfigurāciju).

**Ieteikums (nemainīts kods):** `iriss-listings-daily-sync` un `iriss-marketplace-auto` joprojām salīdzina `Authorization` ar vienkāršu string equality, ne `timingSafeEqual` caur `bearerMatchesAnySecret`. Funkcionāli OK; drošības politikas vienotībai var pārnest uz `cronSecretGate`.

## Laika josla un grafiki

- Vercel **vienmēr** trigerē UTC. Handleros ar Rīgas logu (`morning-summary`, `izmaksas-snapshots`) otrais cron hits apzināti **skip** (mazs lieks izsaukums, nav dubulta e-pasta, ja slot checks strādā).
- `morning-summary` `0 5,6 * * *` ir dokumentsēts kā EEST/EET kompromiss (`lib/admin-morning-summary-email.ts`).
- Vasarā pārbaudīt: `review-ask` logu, `iriss-marketplace-auto` (07 UTC = 10:00 EEST, ne 09:00).

## maxDuration un timeout

- Garie darbi: `dealer-data-sweep`, `csdd-paid-auto`, `iriss-listings-daily-sync`, `vin-scan-canary` (300 s) ar iekšējiem deadline (piem. CSDD sweep 280 s).
- **Ieteikums:** `vercel.json` `functions` ieraksti `quick-eval-cleanup`, `csdd-paid-auto`, `dealer-coverage-refresh`, `iriss-autoparks-registrs` (maršrutā nav `maxDuration`) lai preview/production limits sakristu ar route eksportu.
- `iriss-autoparks-registrs`: nav `try/catch` ar `console.error` (kļūda iet uz Next default). Drošs papildinājums nākotnē.

## Kļūdu logošana

| Stāvoklis |
|-----------|
| Lielākajai daļai ir `console.error("[cron/…]", …)` vai `console.warn` apakšuzdevumiem |
| `iriss-autoparks-registrs` atgriež JSON bez globāla catch (ieteikums papildināt) |
| `dealer-data-sweep` logē apakšsweep kļūdas kā warn, turpina |

## Maksas avoti un limiti

| Cron | Avots | Ierobežojumi kodā |
|------|-------|-------------------|
| csdd-paid-auto | e.csdd maksas | `csddPaidAutoDailyMax`, enabled flag, sweep deadline |
| dealer-data-sweep | OneAuto, TheCarApi, Smart-ID | 1 job/run, retry schedule |
| iriss-listings / marketplace-auto | Relejs, Apify | Schedule slots, search costs store, skip bez token |
| vin-scan-canary | VIN avoti | Partijas, 270 s budžets, alert dedupe |
| izmaksas-snapshots | Stripe/Vercel/Anthropic/Apify API | Tikai snapshot, ne pasūtījumi |
| vin-memory-auction-* | Autobid/Openlane/relejs | Env lapu/batch limiti, dienas lot-VIN limits |

**Ieteikums:** turpināt uzturēt `MAX_JOBS_PER_RUN` un dienas skaitītājus; ja tiek pievienots jauns cron ar maksas API, obligāti env flag + «empty skip».

## Veiktie koda labojumi (šis PR)

1. `cronSecretGate` maršrutos, kas agrāk deva 403 bez `Authorization`.
2. `iriss-marketplace-ttl`: auth kā citur, `maxDuration`, kļūdu logs.
3. Testi: `cronSecretGate` unit testi; integrācijas auth testi trim maršrutiem ar mock.

## Atvērtie ieteikumi (ārpus PR scope)

- Pievienot `vercel.json` `functions.maxDuration` tiem maršrutiem, kuriem tikai route eksports.
- `iriss-autoparks-registrs`: `maxDuration` + error logging.
- IRISS auth salīdzinājumus pārnest uz `bearerMatchesAnySecret`.
- Pārskatīt vasaras laikus kritiskajiem e-pastiem (`review-ask`, marketplace auto).