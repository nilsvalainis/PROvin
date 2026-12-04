# Vides mainīgo audits (2026-12)

Datums: 2026-12-04. Repozitorijs: PROVIN. Zars: `main` (lasīšanas audits, kods nemainīts).

## Metodika

- Meklēts: `process.env.*`, `process.env['…']`, `import.meta.env.*` mapēs **app**, **lib**, **scripts**, **relay**.
- Salīdzinājums ar **.env.example** (komētaros un aktīvās rindās ar `VAR=`).
- Papildus skatīti **docs/** un **relay/** README (nosaukumi, ne vērtības).
- **Nav** iekļauts: `components/`, `middleware.ts`, `next.config.ts` (ārpus uzdevuma apjoma).
- Atskaitē tikai **nosaukumi**, bez vērtību citātiem.
- **Ierobežojums:** mainīgie, kas lasīti tikai kā \`env.VAR\` funkciju parametram (noklusējums \`process.env\`), bet nav tieša \`process.env.VAR\` teksta, var neskaitīties (piem. \`ADMIN_GOOGLE_LOGIN_ENABLED\` \`lib/admin-session-token.ts\`).

## Kopsavilkums

| Rādītājs | Skaits |
|---|---:|
| Unikāli mainīgie kodā (app/lib/scripts/relay) | 349 |
| Nosaukumi .env.example | 217 |
| Izmantoti, bet nav .env.example | 200 |
| .env.example, bet nav kodā (skatīt 2. sadaļu) | 69 |
| NEXT_PUBLIC_* ar KEY/SECRET/TOKEN/PASSWORD nosaukumā | 2 |
| Vietas ar `?? ""` / `|| ""` (visas mapes) | 178 |
| No tām ar AUTH/TOKEN u.tml. raksturojumu | 126 |

Ziņai: Andris.

---

## 1. Izmantoti kodā, bet nav .env.example

Kopā **200** nosaukumi. Liela daļa ir **Hetzner releja** konfigurācija ( dokumentēta `relay/*/README.md`, ne centrālajā `.env.example` ), **skriptu** artefaktu ceļi un **platformas** env (`NODE_ENV`, `VERCEL`, `CI`).

### 1a. Lietotnes un lib (augstāka prioritāte dokumentācijai)

- ADMIN_BG_JOBS
- ADMIN_BG_JOBS_DIR
- ADMIN_COPILOT_CHAT_BLOB_PREFIX
- ADMIN_COPILOT_CHAT_DIR
- ADMIN_IRISS_LIMITS_BLOB_PREFIX
- ADMIN_IRISS_LIMITS_DIR
- ADMIN_IRISS_LOGISTICS_BLOB_PREFIX
- ADMIN_MOBILE_SHOT_DIR
- ADMIN_MOBILE_TEST_URL
- ADMIN_ORDER_DRAFT_CACHE_TTL_MS
- ADMIN_PKD_INVOICE_DIR
- ADMIN_STRIPE_DETAIL_CACHE_TTL_MS
- ADMIN_STRIPE_INDEX_HARD_TTL_MS
- ADMIN_STRIPE_INDEX_SOFT_TTL_MS
- ADMIN_STRIPE_PAID_LIST_CACHE_TTL_MS
- ADMIN_WORKSPACE_VERIFY_PERSIST
- ALLOW_ADMIN_MOBILE_SHELL_TEST
- AUTODNA_BALANCE_MIN
- AUTODNA_CHROME_CHANNEL
- AUTODNA_DATA_DIR
- AUTODNA_IDLE_CLOSE_MIN
- AUTODNA_PURCHASE_LIVE
- AUTODNA_RELAY_HOST
- AUTODNA_RELAY_PORT
- AUTODNA_RELAY_TOKEN
- AUTODNA_RELAY_URL
- AUTODNA_WEB_EMAIL
- AUTODNA_WEB_PASSWORD
- B2B_INVOICE_SELLER_BANK
- BILUPPGIFTER_API_KEY
- CAPTCHA_BUDGET_FILE
- CARVERTICAL_BALANCE_MIN
- CARVERTICAL_CHROME_CHANNEL
- CARVERTICAL_DATA_DIR
- CARVERTICAL_EMAIL
- CARVERTICAL_PASSWORD
- CARVERTICAL_RELAY_HOST
- CARVERTICAL_RELAY_PORT
- CARVERTICAL_RELAY_TOKEN
- CARVERTICAL_RELAY_URL
- COPILOT_MODEL
- COPILOT_MONTHLY_USD_CAP
- CSDD_BASE_URL
- CSDD_CACHE_TTL_MS
- CSDD_MAX_PER_MINUTE
- CSDD_PAID_AUTO_B2B_ENABLED
- CSDD_PAID_AUTO_DAILY_MAX
- CSDD_PAID_AUTO_ENABLED
- CSDD_PDF_INBOX_TOKEN
- CSDD_WS_PASSWORD
- CSDD_WS_USER
- DEALER_CHECK_BLOB_PREFIX
- DEALER_CHECK_DIR
- DEALER_INGEST_CAPTURE_OUT
- DROPBOX_CSDD_REGISTRS_PATH
- GOOGLE_MAPS_GEOCODING_API_KEY
- IRISS_API_BASE
- IRISS_AUTOPARKS_V2_STAFF
- IRISS_CANCEL_PROBE
- IRISS_CSDD_SYNC_PERIODIC
- IRISS_LISTINGS_READ_CACHE_TTL_MS
- IRISS_PASUTIJUMI_BLOB_BACKUP_TRIM_MIN_INTERVAL_MS
- IRISS_SCAN_BLOB_LIST_CACHE_TTL_MS
- IRISS_TAME_COMMISSION_ALLOW_BLOB
- IRISS_TAME_COMMISSION_DIR
- IRISS_TTR_DATE_FORMAT
- IRISS_TTR_DIR
- IRISS_VPN_HOLD
- IRISS_VPN_HOLD_247
- IRISS_VPN_IDLE_MIN
- IRISS_WAYBILL_LEDGER_DIR
- IRISS_WAYBILL_REPLACE_STOP
- IRISS_WAYBILL_WARM_BROWSER
- IRISS_WAYBILL_WARM_IDLE_MIN
- IRISS_WAYBILL_WORKER_LIVE
- NEXT_PUBLIC_DEALER_COVERAGE_HINT
- NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
- NEXT_PUBLIC_TURNSTILE_SITE_KEY
- ONEAUTO_DAILY_ALERT_EUR
- PROD_OFFER_URL
- PROVIN_AUTODNA_CALLBACK_URL
- PROVIN_CARVERTICAL_CALLBACK_URL
- PROVIN_DNA_SEARCH_HTML_OUT
- PROVIN_ECSDD_CALLBACK_URL
- PROVIN_LTAB_CALLBACK_URL
- PROVIN_TRAFICOM_CALLBACK_URL
- RAIL_CAPTURE_OUT
- RAIL_MOCKUP_OUT
- REPORT_RECIPIENT_BLOCKLIST
- REVIEW_ASK_AUTO_DISABLED
- SMARTID_PERSONAL_CODE
- TIMELINE_CAPTURE_OUT
- UNIT_FACT_CHECK_AI
- VAPID_PRIVATE_KEY
- VAPID_PUBLIC_KEY
- VAPID_SUBJECT
- VENDOR_PDF_EVAL_DIR
- VERCEL
- VIN_MEMORY_LOT_VIN_BATCH
- VIN_SCAN_BLOB_PREFIX
- VIN_SCAN_DIR
- VIN_SCAN_HEALTH

### 1b. Relejs un platformas (bieži servera /etc/*.env)

- AUTO1_DETAIL_URL_TEMPLATE
- AUTO1_LIST_API_RE
- AUTO1_PROBE_URL
- AUTOBID_LOGGED_IN_TEXT
- AUTOBID_LOGIN_URL
- AUTOBID_PASS
- AUTOBID_PASS_SELECTOR
- AUTOBID_PROBE_URL
- AUTOBID_SUBMIT_SELECTOR
- AUTOBID_USER
- AUTOBID_USER_SELECTOR
- CHROME_EXECUTABLE
- CHROME_PATH
- CSDD_BASE_URL
- CSDD_CACHE_TTL_MS
- CSDD_MAX_PER_MINUTE
- CSDD_PAID_AUTO_B2B_ENABLED
- CSDD_PAID_AUTO_DAILY_MAX
- CSDD_PAID_AUTO_ENABLED
- CSDD_PDF_INBOX_TOKEN
- CSDD_RELAY_HOST
- CSDD_RELAY_PORT
- CSDD_WS_PASSWORD
- CSDD_WS_USER
- DISPLAY
- ECARSTRADE_LOGGED_IN_TEXT
- ECARSTRADE_LOGIN_URL
- ECARSTRADE_PROBE_URL
- ECARSTRADE_WARMUP_PATH
- ECSDD_ACCOUNT
- ECSDD_APP_UID
- ECSDD_CHROME_CHANNEL
- ECSDD_DATA_DIR
- ECSDD_MAX_PER_HOUR
- ECSDD_PAID_APP_REGISTER
- ECSDD_RELAY_HOST
- ECSDD_RELAY_PORT
- ECSDD_SMARTID_TIMEOUT_SEC
- ECSDD_SMS_TRIGGER_EMAIL
- LISTINGS_CHROME_CHANNEL
- LISTINGS_CHROME_EXECUTABLE
- LISTINGS_DETAIL_MAX_FETCHES_PER_DAY
- LISTINGS_ET_DETAIL_BUDGET_MS
- LISTINGS_ET_DETAIL_PRICE_MAX
- LISTINGS_FETCH_BACKOFF_MIN
- LISTINGS_HEADLESS
- LISTINGS_LOCALE
- LISTINGS_LOTVIN_MAX_PER_DAY
- LISTINGS_MANUAL_LOGIN_MINUTES
- LISTINGS_MAX_FETCHES_PER_DAY
- LISTINGS_MAX_PAGES
- LISTINGS_MAX_QUEUE
- LISTINGS_NOVNC_PORT
- LISTINGS_NOVNC_WEB
- LISTINGS_PROFILES_DIR
- LISTINGS_RELAY_HOST
- LISTINGS_RELAY_PORT
- LISTINGS_RELAY_TOKEN
- LISTINGS_STATE_FILE
- LISTINGS_TIMEZONE
- LISTINGS_USER_AGENT
- LISTINGS_VINSCAN_CONCURRENCY
- LISTINGS_VINSCAN_MAX_FETCHES_PER_DAY
- LISTINGS_X11VNC_PORT
- LTAB_CHROME_CHANNEL
- LTAB_DATA_DIR
- LTAB_MAX_PER_HOUR
- LTAB_NIGHT_FROM
- LTAB_NIGHT_TO
- LTAB_RELAY_HOST
- LTAB_RELAY_PORT
- LTAB_SESSION_TTL_MIN
- LTAB_SMARTID_TIMEOUT_SEC
- OPENLANE_ALLOW_PUBLIC_FALLBACK
- OPENLANE_DETAIL_URL_TEMPLATE
- OPENLANE_LOGGED_IN_TEXT
- OPENLANE_PASS
- OPENLANE_PROBE_URL
- OPENLANE_USER
- TRAFICOM_CACHE_DAYS
- TRAFICOM_CHROME_CHANNEL
- TRAFICOM_DATA_DIR
- TRAFICOM_EPARAKSTS_TIMEOUT_SEC
- TRAFICOM_EPARAKSTS_USER_NUMBER
- TRAFICOM_MAX_PER_HOUR
- TRAFICOM_MIN_INTERVAL_SEC
- TRAFICOM_RELAY_HOST
- TRAFICOM_RELAY_PORT
- TRAFICOM_RELAY_TOKEN
- TRAFICOM_SESSION_TTL_MIN

### 1c. Skripti un IDE/test vide

- ARTIFACT_DIR
- AWS_LAMBDA_FUNCTION_NAME
- CAPTURE_BASE_URL
- CAPTURE_DZ_LOGO_ARTIFACT
- CAPTURE_IRISS_M7B
- CAPTURE_IRISS_M7B_PROD
- CI
- DEALER_INGEST_CAPTURE_OUT
- NETLIFY
- NODE_ENV
- PREVIEW_URL
- RAIL_CAPTURE_OUT
- RAIL_MOCKUP_OUT
- SCREENSHOT_DIR
- TIMELINE_CAPTURE_OUT
- TIMING_REPORT
- VENDOR_PDF_EVAL_DIR
- VERCEL
- VERCEL_ENV
- VERCEL_TOKEN
- VERCEL_URL
- VITEST
- VITEST_ALLOW_PROD_BLOB

### 1d. Minēti docs, bet nav .env.example

- AUTOBID_PASS
- AUTOBID_USER
- DROPBOX_CSDD_REGISTRS_PATH
- IRISS_AUTOPARKS_V2_STAFF
- LISTINGS_LOTVIN_MAX_PER_DAY
- LISTINGS_MAX_FETCHES_PER_DAY
- LISTINGS_MAX_PAGES
- OPENLANE_PASS
- OPENLANE_USER
- SMARTID_PERSONAL_CODE
- VIN_MEMORY_LOT_VIN_BATCH
- VIN_SCAN_HEALTH

---

## 2. Dokumentēti .env.example, bet nav app/lib/scripts/relay

Kopā **69** nosaukumi.

**Ārpus apjoma:** šie **ir** lietoti `components/`, bet neparādās skenējumā: NEXT_PUBLIC_IRISS_INSTAGRAM_URL, NEXT_PUBLIC_IRISS_TIKTOK_URL, NEXT_PUBLIC_IRISS_YOUTUBE_URL.

### Pilns saraksts (.env.example → nav atrasts kodā)

- ADIFY_PROXY_URL
- ADMIN_COSTS_EUR_TO_USD
- ALLOW_COST_BANDS
- ANTICAPTCHA_API_KEY
- AUTOPARKS_DROPBOX
- AUTOPARKS_DROPBOX_DZA_ROOT
- AUTOPARKS_DROPBOX_ROOT
- B2B_DEMO_PREVIEW_SEED
- B2B_DEMO_SEED_COMPANY
- B2B_DEMO_SEED_EMAIL
- B2B_DEMO_SEED_PASSWORD
- B2B_DEMO_SESSION_SECRET
- B2B_DEMO_TENANT_WRAP_SECRET
- B2B_PARTNER_SESSION_SECRET
- CAPMONSTER_API_KEY
- CONSULTATION_RECOVERY_EMAIL
- CONSULTATION_RECOVERY_PHONE
- COST_UNIT_USD_AUTODNA
- COST_UNIT_USD_CARFAX
- COST_UNIT_USD_CARVERTICAL
- COST_UNIT_USD_ONEAUTO
- COST_UNIT_USD_STATVIN
- CSDD_RELAY_URL
- ECSDD_AUTO_ENABLED
- ECSDD_RELAY_URL
- IRISS_AIVARS_WAKE_TOKEN
- IRISS_AIVARS_WAKE_URL
- IRISS_LISTINGS_AUTOBID_MAX_PAGES
- IRISS_LISTINGS_ECARSTRADE_MAX_PAGES
- IRISS_LISTINGS_FETCH_CONCURRENCY
- IRISS_LISTINGS_FETCH_TIMEOUT_MS
- IRISS_LISTINGS_MAX_SOURCES_PER_RUN
- IRISS_LISTINGS_RELAY_MAX_PAGES
- IRISS_LISTINGS_RELAY_TIMEOUT_MS
- IRISS_LISTINGS_RELAY_TOKEN
- IRISS_LISTINGS_RELAY_URL
- IRISS_LISTINGS_TIME_BUDGET_MS
- IRISS_LOGISTICS_UPLOAD_TOKEN
- IRISS_WAYBILL_AUTO
- JINA_API_KEY
- JOJ_API_BASE_URL
- JOJ_API_KEY
- LISTING_HISTORY_RELAY_TOKEN
- LISTING_HISTORY_RELAY_URLS
- LTAB_AUTO_ENABLED
- LTAB_RELAY_URL
- MARKETPLACE_PROVIDER_AUTOSCOUT24
- MARKETPLACE_PROVIDER_MOBILEDE
- MNT_RELAY_TOKEN
- MNT_RELAY_URL
- NEXT_PUBLIC_IRISS_INSTAGRAM_URL
- NEXT_PUBLIC_IRISS_TIKTOK_URL
- NEXT_PUBLIC_IRISS_YOUTUBE_URL
- NEXT_PUBLIC_PROVIN_SELECT_PUBLIC
- NEXT_PUBLIC_TRAINING_V2
- PROVIN_AUTO_SOURCES_COMPARISON
- PROV_ORDERS_DROPBOX_ROOT
- SPECKR_API_KEY
- STRIPE_PRICE_MINI
- STRIPE_PRICE_PLUS
- STRIPE_PRICE_PREMIUM
- THANKS_SESSION_SECRET
- THECARAPI_ADMIN_ENABLED
- THECARAPI_API_KEY
- THECARAPI_BASE_URL
- THECARAPI_VIN_SCAN_ENABLED
- TWOCAPTCHA_API_KEY
- UPSTASH_REDIS_REST_TOKEN
- UPSTASH_REDIS_REST_URL

Piezīmes:

- Daļa ir **releja / Vercel tikai** mainīgie, ko klients lasa caur `IRISS_LISTINGS_RELAY_*`, `MNT_RELAY_*` u.c. API rutēs, bet nosaukums atšķiras no servera `LISTINGS_RELAY_TOKEN` (sk. .env.example komentārus).
- Daļa ir **feature flag** vai **opcionālas** integrācijas (JoJ, TheCarApi, Speckr), ko UI apstrādā kā „nav konfigurēts”.
- `STRIPE_PRICE_*` var tikt lasīti tikai noteiktos checkout ceļos pārbaudē; ja nav atsauces, iespējams mirušs env vai nākotnes Price ID.

---

## 3. NEXT_PUBLIC_* ar iespējamu noslēpuma noplūdi nosaukumā

Meklēts: `KEY`, `SECRET`, `TOKEN`, `PASSWORD` apakšvirknē pēc `NEXT_PUBLIC_`.

| Mainīgais | Kur lietots (app/lib/scripts/relay) | Piezīme |
|---|---|---|
| NEXT_PUBLIC_GOOGLE_MAPS_API_KEY | lib/iriss-logistics-store.ts | Pārlūka Maps atslēga; Google ieteic ierobežot HTTP referrer. Nosaukums atgādina servera atslēgu, bet ir **publiski iebūvēts** bundle. |
| NEXT_PUBLIC_TURNSTILE_SITE_KEY | lib/turnstile.ts | Cloudflare **site** key (paredzēts publiski). Servera noslēpums ir atsevišķi `TURNSTILE_SECRET_KEY` (nav NEXT_PUBLIC). |

**Nav** atklāts `NEXT_PUBLIC_*SECRET*`, `*PASSWORD*` vai `*TOKEN*` (izņemot site key).

---

## 4. Trūkstošs mainīgais → tukša virkne vai vājš noklusējums

Automātiski atrasti: `process.env.VAR ?? ""`, `process.env.VAR || ""`, un auth raksturojuma mainīgie. Tests faili iekļauti tikai, ja tie atspoguļo produkcijas šablonus.


#### Admin, sesijas un slepenie ceļi

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `lib/admin-auth.ts:39` | ADMIN_USERNAME | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:46` | ADMIN_PASSWORD | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:175` | ADMIN_SECRET | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:181` | ADMIN_SECRET | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:182` | ADMIN_USERNAME | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:183` | ADMIN_PASSWORD | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:198` | ADMIN_SECRET | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:199` | ADMIN_USERNAME | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/admin-auth.ts:200` | ADMIN_PASSWORD | Prod: tukšs, ja nav env; dev: iebūvēti fallback (sk. lib/admin-auth.ts) |
| `lib/b2b-demo-store.ts:55` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/operator-order-auth.ts:6` | OPERATOR_ORDER_SECRET | Trūkstot verifikācija vienmēr false (ceļš slēgts) |
| `lib/pavadzimes-sync-secret.ts:6` | PAVADZIMES_SYNC_SECRET | Trūkstot verifikācija vienmēr false (ceļš slēgts) |

#### Cron Bearer vārti

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `app/api/cron/csdd-paid-auto/route.ts:18` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/dealer-data-sweep/route.ts:38` | ADMIN_DEALER_DATA_CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/dealer-data-sweep/route.ts:39` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-listings-daily-sync/route.ts:14` | ADMIN_IRISS_LISTINGS_CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-listings-daily-sync/route.ts:15` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-marketplace-auto/route.ts:11` | ADMIN_IRISS_LISTINGS_CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-marketplace-auto/route.ts:12` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-marketplace-ttl/route.ts:9` | ADMIN_IRISS_LISTINGS_CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `app/api/cron/iriss-marketplace-ttl/route.ts:10` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |

#### Releji (servera process)

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `relay/provin-autodna/server.mjs:49` | AUTODNA_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `relay/provin-autodna/server.mjs:51` | AUTODNA_WEB_PASSWORD | Trūkstot env → tukša virkne |
| `relay/provin-carvertical/server.mjs:46` | CARVERTICAL_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `relay/provin-carvertical/server.mjs:48` | CARVERTICAL_PASSWORD | Trūkstot env → tukša virkne |
| `relay/provin-ecsdd/server.mjs:56` | ECSDD_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `relay/provin-listings/lib/platforms/openlane.mjs:92` | OPENLANE_PASS | Trūkstot env → tukša virkne |
| `relay/provin-listings/server.mjs:84` | LISTINGS_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `relay/provin-ltab/server.mjs:42` | LTAB_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `relay/provin-traficom/server.mjs:51` | TRAFICOM_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |

#### Webhook autentifikācija

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `app/api/webhooks/dropbox-pavadzimes/route.ts:10` | DROPBOX_APP_SECRET | Trūkstot env → tukša virkne |

#### API atslēgas un trešo pušu integrācijas

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `app/api/carvertical/login-code/route.ts:20` | CSDD_PDF_INBOX_TOKEN | Trūkstot env → tukša virkne |
| `app/api/ecsdd/pdf-inbox/route.ts:38` | CSDD_PDF_INBOX_TOKEN | Trūkstot env → tukša virkne |
| `lib/admin-costs-live.ts:95` | STRIPE_SECRET_KEY | Trūkstot env → tukša virkne |
| `lib/admin-unpaid-orders.ts:163` | STRIPE_SECRET_KEY | Trūkstot env → tukša virkne |
| `lib/captcha-solver.ts:128` | CAPSOLVER_API_KEY | Trūkstot env → tukša virkne |
| `lib/google-contacts.ts:55` | GOOGLE_CONTACTS_CLIENT_SECRET | Trūkstot env → tukša virkne |
| `lib/google-contacts.ts:56` | GOOGLE_CONTACTS_REFRESH_TOKEN | Trūkstot env → tukša virkne |
| `lib/google-contacts.ts:63` | GOOGLE_CONTACTS_CLIENT_SECRET | Trūkstot env → tukša virkne |
| `lib/iriss-pavadzimes-dropbox.ts:45` | DROPBOX_APP_SECRET | Trūkstot env → tukša virkne |
| `lib/oneauto-api.ts:39` | ONEAUTO_API_KEY | Trūkstot env → tukša virkne |

#### Skripti (lokāli / CI)

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `scripts/_eval-prod-sample-run.ts:51` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `scripts/_eval-prod-sample-run.ts:52` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/_mine-style-corpus-run.ts:36` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `scripts/_mine-style-corpus-run.ts:37` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/admin-daily-backup-restore.mjs:213` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/admin-full-backup.mjs:154` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/admin-mobile-iphone-test.mjs:12` | ADMIN_MOBILE_SHOT_DIR | Trūkstot env → tukša virkne |
| `scripts/audit-knowledge-pipeline.mjs:41` | ADMIN_ORDER_DRAFT_DIR | Trūkstot env → tukša virkne |
| `scripts/csdd-relay-server.mjs:28` | CSDD_RELAY_TOKEN | Relejs parasti neļauj startēt ar īsu/tukšu tokenu |
| `scripts/csdd-relay-server.mjs:30` | CSDD_WS_PASSWORD | Trūkstot env → tukša virkne |
| `scripts/iriss-merge-local-to-blob.mjs:273` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/iriss-ttr/plates-sync-now.mjs:17` | IRISS_AIVARS_API_TOKEN | Trūkstot verifikācija vienmēr false (ceļš slēgts) |
| `scripts/iriss-ttr/vpn-ctl.mjs:45` | IRISS_AIVARS_API_TOKEN | Trūkstot verifikācija vienmēr false (ceļš slēgts) |
| `scripts/iriss-ttr/waybill-cancel-probe.mjs:14` | IRISS_AIVARS_API_TOKEN | Trūkstot verifikācija vienmēr false (ceļš slēgts) |
| `scripts/iriss-ttr/waybill-worker.mjs:41` | IRISS_AIVARS_API_TOKEN | Trūkstot verifikācija vienmēr false (ceļš slēgts) |
| `scripts/orders-backup-all.mjs:110` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `scripts/orders-backup-all.mjs:111` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |

#### Blob un glabātuves prefiksi

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `app/api/admin/partner-client-report/route.ts:103` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-ad-spend-store.ts:19` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-ad-visit-store.ts:20` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-bg-jobs-server.ts:86` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-bg-jobs-store.ts:23` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-bg-jobs-store.ts:25` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-bg-jobs-store.ts:33` | ADMIN_BG_JOBS_DIR | Trūkstot env → tukša virkne |
| `lib/admin-bg-jobs-store.ts:39` | ADMIN_BG_JOBS | Trūkstot env → tukša virkne |
| `lib/admin-change-history-store.ts:35` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-consultation-draft-store.ts:28` | ADMIN_CONSULTATION_DRAFT_DIR | Trūkstot env → tukša virkne |
| `lib/admin-copilot-chat-store.ts:38` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-copilot-chat-store.ts:40` | ADMIN_COPILOT_CHAT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-copilot-chat-store.ts:44` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-copilot-chat-store.ts:51` | ADMIN_COPILOT_CHAT_DIR | Trūkstot env → tukša virkne |
| `lib/admin-costs-live.ts:135` | VERCEL_TOKEN | Trūkstot env → tukša virkne |
| `lib/admin-costs-live.ts:187` | ANTHROPIC_ADMIN_API_KEY | Trūkstot env → tukša virkne |
| `lib/admin-drafts-daily-backup.ts:218` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-drafts-daily-backup.ts:219` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-global-search-load.ts:42` | ADMIN_DEMO_ORDERS | Trūkstot env → tukša virkne |
| `lib/admin-order-draft-store.ts:129` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-order-draft-store.ts:130` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-order-draft-store.ts:142` | ADMIN_ORDER_DRAFT_DIR | Trūkstot env → tukša virkne |
| `lib/admin-order-persistence-health.ts:49` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-order-persistence-health.ts:50` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-order-persistence-health.ts:57` | ADMIN_ORDER_DRAFT_DIR | Trūkstot env → tukša virkne |
| `lib/admin-orders-backup.ts:99` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/admin-orders-backup.ts:100` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/admin-orders.ts:57` | ADMIN_DEMO_ORDERS | Trūkstot env → tukša virkne |
| `lib/b2b-partner-credit-store.ts:28` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/blog/comment-store.ts:23` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/blog/post-store.ts:23` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/blog/view-store.ts:64` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/dealer-check-store.ts:59` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/dealer-check-store.ts:65` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/dealer-data-job-store.ts:47` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/dealer-data-job-store.ts:53` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/iriss-limits-store.ts:30` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/iriss-listings-aggregate-store.ts:110` | ADMIN_IRISS_LISTINGS_DIR | Trūkstot env → tukša virkne |
| `lib/iriss-listings-aggregate-store.ts:120` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/iriss-logistics-store.ts:100` | ADMIN_IRISS_LOGISTICS_DIR | Trūkstot env → tukša virkne |
| `lib/iriss-logistics-store.ts:105` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/iriss-pasutijumi-store.ts:165` | ADMIN_IRISS_PASUTIJUMI_VERCEL_FS | Trūkstot env → tukša virkne |
| `lib/iriss-pasutijumi-store.ts:183` | ADMIN_IRISS_PASUTIJUMI_DIR | Trūkstot env → tukša virkne |
| `lib/iriss-pavadzimes-dropbox.ts:43` | DROPBOX_REFRESH_TOKEN | Trūkstot env → tukša virkne |
| `lib/iriss-pavadzimes-dropbox.ts:71` | DROPBOX_ACCESS_TOKEN | Trūkstot env → tukša virkne |
| `lib/iriss-pavadzimes-store.ts:40` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/iriss-scan-store.ts:34` | ADMIN_IRISS_SCAN_VERCEL_FS | Trūkstot env → tukša virkne |
| `lib/iriss-scan-store.ts:58` | ADMIN_IRISS_SCAN_DIR | Trūkstot env → tukša virkne |
| `lib/iriss-tame-commission-store.ts:22` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/listing-peek-photo-bytes.ts:11` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/listing-peek-store.ts:158` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/marketplace/apify-client.ts:21` | APIFY_TOKEN | Trūkstot env → tukša virkne |
| `lib/marketplace/providers/carapis.ts:11` | CARAPIS_API_KEY | Trūkstot env → tukša virkne |
| `lib/marketplace/store.ts:40` | ADMIN_IRISS_MARKETPLACE_DIR | Trūkstot env → tukša virkne |
| `lib/marketplace/store.ts:45` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/notify-report-ready-handler.ts:284` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/notify-report-ready-handler.ts:296` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/order-auto-intake.ts:295` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `lib/order-listing-history-retry.ts:94` | CRON_SECRET | Trūkšot secrets saraksts tukšs → cron atgriež 503 (lib/cron-bearer.ts) |
| `lib/pkd-commission-invoice-store.ts:22` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/pkd-commission-invoice-store.ts:31` | ADMIN_PKD_INVOICE_DIR | Trūkstot env → tukša virkne |
| `lib/pkd-commission-invoice-store.ts:34` | ADMIN_ORDER_DRAFT_DIR | Trūkstot env → tukša virkne |
| `lib/quick-eval-store.ts:63` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/sample-report-click-store.ts:39` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/vin-scan/probes-extra.ts:150` | VEGVESEN_API_KEY | Trūkstot env → tukša virkne |
| `lib/vin-scan/store.ts:48` | BLOB_READ_WRITE_TOKEN | Trūkstot Blob rakstīšana/kešs izslēdzas, klusā degradācija |
| `lib/vin-scan/store.ts:52` | ADMIN_ORDER_DRAFT_BLOB_PREFIX | Trūkstot env → tukša virkne |
| `lib/vin-sources/nummerplade.ts:29` | NUMMERPLADE_API_KEY | Trūkstot env → tukša virkne |

#### Citi nozīmīgi (nav AUTH, bet tukša virkne)

| Fails:rinda | Mainīgais | Piezīme |
|---|---|---|
| `app/api/admin/business-links/route.ts:12` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/admin/client-links/route.ts:16` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/admin/client-links/send-email/route.ts:40` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/business-link/checkout/route.ts:95` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/checkout/partner/topup/route.ts:20` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/checkout/route.ts:136` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/checkout/test-pricing/route.ts:155` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `app/api/client-link/checkout/route.ts:79` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |
| `lib/site-url.ts:7` | NEXT_PUBLIC_SITE_URL | Skatīt koda kontekstu |


### Īpaši admin autentifikācija

| Fails:rinda | Uzvedība, ja env tukšs |
|---|---|
| lib/admin-session-token.ts:90-94 | `ADMIN_SECRET`: dev → `ADMIN_DEV_FALLBACK_SECRET`; production → `""` (sesijas paraksts neizdosies). |
| lib/admin-auth.ts:38-49 | `ADMIN_USERNAME` / `ADMIN_PASSWORD`: dev → `admin` / `provin-local-dev`; production → `""` (login ar paroli neiespējams, ja nav Google). |
| lib/thanks-session.ts:26-32 | `THANKS_SESSION_SECRET` → fallback `ADMIN_SECRET` → dev secret; production bez abiem → `""`. |
| lib/cron-bearer.ts:26-27 | Nav neviena secret → **503** `missing_cron_secret` (nevis atvērti vārti). |
| lib/operator-order-auth.ts:6-16 | `OPERATOR_ORDER_SECRET` tukšs → `verifyOperatorOrderKey` vienmēr false. |

### Releji

| Fails:rinda | Uzvedība |
|---|---|
| scripts/csdd-relay-server.mjs:28-36 | Tukšs `CSDD_RELAY_TOKEN` → process.exit(1). |
| relay/provin-listings/server.mjs:84,108 | Tukšs/īss `LISTINGS_RELAY_TOKEN` → starta kļūda. |
| relay/provin-mnt/server.mjs:39 | Tukšs/īss `MNT_RELAY_TOKEN` → exit(1). |

---

## 5. Ieteikumi (bez koda izmaiņām šajā uzdevumā)

1. Papildināt `.env.example` ar augstās prioritātes lib mainīgajiem (B2B banka, VAPID, `ADMIN_GOOGLE_LOGIN_ENABLED`, VIN scan ceļi u.c.).
2. Releja env grupēt atsevišķā `docs/…` tabulā ar atsauci uz `relay/*/README.md`.
3. `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: pārliecināties, ka Cloud Console atslēgai ir tikai Maps JavaScript API un referrer ierobežojumi.
4. Periodiski atkārtot skenējumu pēc lielām integrācijām (jaunie `ADMIN_*_BLOB_PREFIX` u.c.).

---

*Ģenerēts automātiskā skenējumā; manuāli pārbaudīt edge gadījumus un env, kas lasīti tikai caur `getenv` wrapperiem.*
