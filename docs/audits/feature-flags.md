# Feature flags un env slēdžu audits

Datums: 2025-12-04. **1. solis:** dokumentācija un reģistrs. **2. solis:** `lib/env-boolean.ts` un droša migrācija bez uzvedības maiņas (izņemot komentārus / `.env.example`).

Atvērtie parādi: `FEATURE_FLAGS_OPEN_DEBT_COUNT = 11` (atbilst `it.todo` skaitam `lib/feature-flags-audit.test.ts`).

## Mērķis

Sistemātiski uzskaitīt funkciju slēdžus, env vārtotos ceļus, hardcoded karogus un konfigurācijas karogus (Blob/JSON u.c.), norādīt parsēšanu, noklusējumu un riskus. Env **vērtības** šeit netiek izrakstītas - tikai mainīgo nosaukumi.

## Metodoloģija

- Meklēšana pa `lib/`, `app/`, `components/`, `middleware.ts`: `process.env.*`, `_ENABLED` / `_DISABLED`, `NEXT_PUBLIC_*` booleāni, hardcoded `const … = true|false`, kill-switch un demo režīmi.
- Salīdzinājums ar `.env.example` un esošajiem testiem (`cost-caps.test.ts`, `thecarapi-flags`, `feature-flags-v2.ts` u.c.).
- **Nav** veikti maksas/AI/CSDD/Dropbox/Stripe izsaukumi un nav lasītas produkcijas env vērtības.

## Parsēšanas shēmas (fragmentācija)

| Shēma | Palīgfunkcija | Kur lietots (pēc 2. solis) |
| --- | --- | --- |
| Opt-in `1/true/yes/on` | `parseEnvBooleanOptInOn` | promo, CSDD enabled, admin AI demo, legacy standalone audits |
| Opt-in `1/true/yes` (bez `on`) | `parseEnvBooleanOptInNoOn` | feature-flags v2, ecsdd/ltab/traficom, fixtures, captcha force proxy, relay |
| Opt-out tukšs = ieslēgts | `parseEnvBooleanOptOut` | marketplace, CSDD B2B, demo orders, listings raw/OCR, M1 fallback |
| Strikti `true` (case-sensitive) | `parseEnvBoolean` | TheCarApi karogi |
| Strikti `1` (case-sensitive) | `parseEnvBoolean` | Google admin login, avotu salīdzinājums |
| Tri-state + default | `parseEnvBooleanWithDefault` | ikdienas draft backup `envFlag` |
| Nav migrēts | tiešā salīdzināšana | `TECH_RISK_V2`, `ALLOW_COST_BANDS` (bez trim), review ask, waybill auto, dealer hint |
| Hardcoded | - | PROVIN SELECT, radars, miris UI |

## Slēdžu reģistrs

### Admin AI un komentāri

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `AI_DEMO_ONLY` | `lib/admin-ai-access.ts` | `1/true/yes/on` → tikai DEMO | Izslēgts (visi pasūtījumi) | AI admin pogas/API |
| `AI_HISTORICAL_REPORTS` | `lib/admin-ai-historical-context.ts` | `0/false/no/off/disabled` izslēdz | **Ieslēgts** (`1`) | Citu auditu konteksts ✨ |
| `TRAINING_V2` | `lib/feature-flags-v2.ts` | `envOn` | Izslēgts | Apmācības panelis v2 (serveris) |
| `NEXT_PUBLIC_TRAINING_V2` | `lib/feature-flags-v2.ts` | `envOn` | Izslēgts | Tas pats UI (bundle) |
| `LENGTH_RULES_V2` | `lib/feature-flags-v2.ts` | `envOn` | Izslēgts | Garuma noteikumi v2 |
| `NEXT_PUBLIC_LENGTH_RULES_V2` | `lib/feature-flags-v2.ts` | `envOn` | Izslēgts | Garuma UI (ja lietots) |
| `TECH_RISK_V2` | `lib/admin-ai-tech-pipeline-config.ts` | tikai `=== "1"` | Izslēgts | Tehnisko risku v2 pipeline |
| `TECH_RISK_V2_ENABLED` | `lib/admin-ai-tech-pipeline-config.ts` | moduļa ielāde | kā `TECH_RISK_V2` build laikā | Eksports bez runtime env maiņas |
| `ALLOW_COST_BANDS` | `lib/admin-ai-tech-pipeline-config.ts` | `1` vai `true` | Izslēgts | EUR joslas no KB |
| `PROVIN_AUTO_SOURCES_COMPARISON` | `lib/admin-sources-comparison-config.ts` | tikai `=== "1"` | Izslēgts | Avotu salīdzinājums Prepare Draft |
| `VENDOR_PDF_PRIMARY` | `lib/copilot-vendor-pdf-agent.ts` | string (`sonnet`/`gemini`) | `sonnet` | PDF lasījuma modelis (nav booleāns, bet uzvedības slēdzis) |

### Maksas API un automātika (serveris)

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `CSDD_PAID_AUTO_ENABLED` | `lib/csdd-paid-auto-logic.ts` | `1/true/yes/on` | Izslēgts | Automātiskā CSDD maksas izziņa |
| `CSDD_PAID_AUTO_B2B_ENABLED` | `lib/csdd-paid-auto-logic.ts` | `0/false/no/off` izslēdz | **Ieslēgts** (kopā ar galveno) | B2B atskaites auto-CSDD |
| `THECARAPI_VIN_SCAN_ENABLED` | `lib/vin-scan/thecarapi-flags.ts` | tikai `=== "true"` + atslēga | Izslēgts | VIN SCAN TheCarApi |
| `THECARAPI_ADMIN_ENABLED` | `lib/vin-scan/thecarapi-flags.ts` | tikai `=== "true"` + atslēga | Izslēgts | Admin poga TheCarApi |
| `ECSDD_AUTO_ENABLED` | `lib/ecsdd-auto.ts` | `1/true/yes` | Izslēgts | e.csdd pēc apmaksas |
| `LTAB_AUTO_ENABLED` | `lib/ltab-auto.ts` | `1/true/yes` | Izslēgts | LTAB OCTA pēc apmaksas |
| `TRAFICOM_AUTO_ENABLED` | `lib/traficom-fi-auto-logic.ts` | `1/true/yes` | Izslēgts | Traficom FI auto |
| `PROMO_BF_ENABLED` | `lib/promo/black-friday.ts` | `1/true/yes/on` | Izslēgts | Black Friday checkout |

### Tirgus / Apify / IRISS sludinājumi

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `MARKETPLACE_LOADS_ENABLED` | `lib/marketplace/cost-caps.ts` | opt-out `false/0/off/no` | **Ieslēgts** (tukšs) | Manuālā Apify ielāde |
| `MARKETPLACE_AUTO_ENABLED` | `lib/marketplace/cost-caps.ts` | opt-out | **Ieslēgts** (tukšs) | Cron auto ielāde (`vercel.json`) |
| `MARKETPLACE_USE_FIXTURES` | `lib/marketplace/apify-client.ts` | `1/true/yes` | Izslēgts | Fixtures bez Apify |
| `MARKETPLACE_RADAR_LOADS_ENABLED` | `lib/marketplace/radar-pause.ts` | **hardcoded `false`** | Vienmēr izslēgts | Radara mobile.de/AS24 |
| `IRISS_LISTINGS_STORE_RAW` | `lib/iriss-listings-aggregate-store.ts` | opt-out | **Ieslēgts** (tukšs) | Neapstrādāta NUXT glabāšana |
| `IRISS_LISTINGS_VIN_OCR` | `lib/iriss-listings-vin-ocr.ts` | opt-out | **Ieslēgts** (`1`) | VIN OCR no foto |
| `IRISS_LISTINGS_AUTOBID_VIA_RELAY` | `lib/iriss-listings-sync.ts` | `1/true/yes` | Izslēgts | Autobid caur releju |
| `IRISS_LISTINGS_ECARSTRADE_VIA_RELAY` | (sk. sync konfig.) | `1` tipiski | Izslēgts | eCarsTrade cenas caur releju |
| `AUTOPARKS_DROPBOX` | `lib/iriss-autoparks-files.ts` | `off` izslēdz | Ieslēgts (ja Dropbox konfig.) | Autoparks Dropbox vs Blob |

### Auth, admin, cron

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `ADMIN_GOOGLE_LOGIN_ENABLED` | `lib/admin-session-token.ts` | tikai `=== "1"` | Izslēgts | Google OAuth admin |
| `ADMIN_DEMO_ORDERS` | `lib/admin-orders.ts` | `0/false/no/off` izslēdz | **Ieslēgts** | Demo pasūtījumi sarakstā |
| `REVIEW_ASK_AUTO_DISABLED` | `lib/review-ask-cron.ts` | tikai `=== "1"` | Izslēgts | Atsauksmes e-pasts cron |
| `IRISS_WAYBILL_AUTO` | `lib/iriss-waybill-auto.ts` | tikai `=== "1"` | Izslēgts | Standarta pavadzīmju auto |
| `VIN_SOURCES_BROWSER` | `lib/vin-sources/browser.ts` | `on`/`off`; bez Vercel = on | Lokāli on, Vercel off | Playwright VIN avoti |

### CapSolver / captcha (izmaksu risks)

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `CAPSOLVER_FORCE_PROXY` | `lib/captcha-solver.ts` | `env` helper | Izslēgts | mnt.ee vecais ceļš |
| `CAPSOLVER_MNT_V3_M1` | `lib/captcha-solver.ts` | `0` izslēdz | Ieslēgts (ja nav `0`) | M1 V3 fallback (~maksas) |

### Publiskais bundle (`NEXT_PUBLIC_*`)

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_PROVIN_AUDITS_STANDALONE_PUBLIC` | `lib/legacy-standalone-product-routes.ts` | `1/true/yes/on` | Izslēgts | `/provin-audits` publiski |
| `NEXT_PUBLIC_PROVIN_SELECT_PUBLIC` | `.env.example` | **nav lasīšanas kodā** | - | Dokuments novecojis (sk. FF-004) |
| `NEXT_PUBLIC_DEALER_COVERAGE_HINT` | `lib/dealer-coverage-kb.ts` | tikai `=== "1"` | Izslēgts | Dīlera pārklājuma hints |
| `NEXT_PUBLIC_TIKTOK_PIXEL_ID` | `lib/analytics-public.ts` | `0` izslēgts; else fallback ID kodā | **Pixel ID kodā**, ja env tukšs | TikTok pixel |
| `NEXT_PUBLIC_META_PIXEL_ID` | `lib/meta-pixel.ts` | tukšs = off | Izslēgts | Meta pixel |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `lib/turnstile.ts` | tukšs = off | Izslēgts | Cloudflare Turnstile |

### Datu / backup karogi

| Nosaukums | Vieta | Parsēšana | Noklusējums | Ko kontrolē |
| --- | --- | --- | --- | --- |
| `ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB` | `lib/admin-drafts-daily-backup.ts` | `envFlag` | **Izslēgts** | Nakts snapshot uz Blob |
| `ADMIN_DRAFT_DAILY_BACKUP_INCLUDE_ORDER_BLOB` | `lib/admin-drafts-daily-backup.ts` | `envFlag` | **Ieslēgts** | PRO draft backup |
| `ADMIN_DRAFT_DAILY_BACKUP_INCLUDE_IRISS_BLOB` | `lib/admin-drafts-daily-backup.ts` | `envFlag` | **Ieslēgts** | IRISS Blob backup |
| `IRISS_PASUTIJUMI_BLOB_WRITE_BACKUPS` | `lib/iriss-pasutijumi-store.ts` | `1/true/yes/on` | **Izslēgts** (`0`) | Blob backup snapshot |
| `IRISS_PASUTIJUMI_LOCAL_FULL_BUNDLE` | (store / env) | `1` | Dok.: ieslēgts | Pilns lokālais bundles |
| `ADMIN_*_DIR=0/off` | daudzi store | string | atkarīgs | Glabātuves izslēgšana |

### Hardcoded / miris UI un ceļi

| Karogs | Vieta | Vērtība | Ko kontrolē |
| --- | --- | --- | --- |
| `isProvinSelectPublic()` | `lib/provin-select-flags.ts` | vienmēr `false` | PROVIN SELECT publiski |
| `MARKETPLACE_RADAR_LOADS_ENABLED` | `lib/marketplace/radar-pause.ts` | `false` | Radara ielādes |
| `PROVIN_KB_EUR_ACTIVE` | `lib/provin-kb.ts` | `false` | KB EUR joslas AI |
| `AI_EXTRACT_DISABLED` | `app/api/admin/reports/ai-extract/route.ts` | `true` | AI PDF extract API (410) |
| `SHOW_PACKS` | `components/b2b/B2bPartnerLandingInfo.tsx` | `false` | B2B pakas UI |
| `SHOW_COSTS` / `SHOW_SUM_SORT` | autoparks v2 komponentes | `false` | Iekšējais UI |
| `IRISS_ORDER_ROOM_SHOW_CHANGE_HISTORY` | `components/admin/IrissOrderRoom.tsx` | `false` | Vēstures panelis |

## Atradumi (FF-001 …)

| ID | Risks | Apraksts | Ieteikums | Lēmums |
| --- | --- | --- | --- | --- |
| **FF-001** | Vidējs (izmaksas) | `MARKETPLACE_LOADS_ENABLED` un `MARKETPLACE_AUTO_ENABLED`: tukšs env = **ieslēgts** (Nils 30.10.2026). | Dokumentēts `.env.example` un šeit kā apzināts; uzvedība nemainīta. Ja vajag auto izslēgt, `MARKETPLACE_AUTO_ENABLED=false`. | **Apzināts (2025-12-04)** |
| **FF-002** | Zems (dokumentācija) | Bijušais komentārs apgalvoja, ka auto „vienmēr izslēgts kodā”. | Komentārs labots `lib/marketplace/cost-caps.ts`; loģika nemainīta. | **Aizvērts (2. solis)** |
| **FF-003** | Vidējs (konsekvence) | `MARKETPLACE_RADAR_LOADS_ENABLED` ir hardcoded `false`, kamēr pasūtījumu ielādei izmanto env. Admin UI rāda atšķirīgu uzvedību radaram vs pasūtījumam. | Vienot vai nu env slēdzis, vai skaidri dokumentēt, ka radars apzināti miris. | **lēmums Claude/Nils** |
| **FF-004** | Vidējs (drift) | `.env.example` minēja `NEXT_PUBLIC_PROVIN_SELECT_PUBLIC`, bet kods to nelasa. | `.env.example` skaidro, ka SELECT slēgts kodā; env noņemts no piemēra. | **Aizvērts (2. solis)** |
| **FF-005** | Vidējs (operācijas) | TheCarApi karogi pieņem tikai `true`, ne `1`/`yes`. | Migrēts uz `parseEnvBoolean` (strikti); `.env.example` precizēts. Paplašināšana uz `1` = **lēmums Claude/Nils**. | **Daļēji (dok. + refaktor)** |
| **FF-006** | Zems | `ADMIN_GOOGLE_LOGIN_ENABLED` tikai `1`. | Migrēts ar to pašu striktumu; `.env.example` komentārs. `true`/`yes` atbalsts = **lēmums Claude/Nils**. | **Daļēji (dok. + refaktor)** |
| **FF-007** | Vidējs | `TECH_RISK_V2` / `PROVIN_AUTO_SOURCES_COMPARISON` tikai `=== "1"`; `TECH_RISK_V2_ENABLED` fiksēts moduļa ielādē (bez hot toggle). | Runtime lasīšana vai build-time dokumentācija admin panelī. | **lēmums Claude/Nils** |
| **FF-008** | Vidējs (bundle split) | `TRAINING_V2` un `NEXT_PUBLIC_TRAINING_V2` (un `LENGTH_RULES_V2` pāris) var šķirt serveri no UI. | Vienots avots vai deploy checklist abi env. | 2. solis |
| **FF-009** | Vidējs (izmaksas/AI) | `AI_HISTORICAL_REPORTS` noklusējums **ieslēgts**; papildu konteksts katram ✨ izsaukumam. | Ja vajag taupīt, produkcijā `AI_HISTORICAL_REPORTS=0` un pārbaudīt testus. | **lēmums Claude/Nils** |
| **FF-010** | Vidējs (privātums/analītika) | `getTikTokPixelId()` lieto iebūvētu noklusējuma ID, ja env nav iestatīts (tikai `0` izslēdz). | Produkcijā vienmēr eksplicīts env vai mainīt noklusējumu uz `null`. | **lēmums Claude/Nils** |
| **FF-011** | Zems | `NEXT_PUBLIC_DEALER_COVERAGE_HINT` tikai `=== "1"` (ne `true`). | Vienot ar `legacy-standalone` parsēšanu. | 2. solis |
| **FF-012** | Zems (krātuve) | `IRISS_LISTINGS_STORE_RAW` tukšs = ieslēgts; var piepildīt Blob. | Preview/produkcijā `=0`, ja nav vajadzīgs debug. | **lēmums Claude/Nils** |
| **FF-013** | Vidējs (izmaksas/CPU) | `IRISS_LISTINGS_VIN_OCR` noklusējums ieslēgts (`?? "1"`). | Dokumentēt izslēgšanu ar `0` periodos bez OCR. | **lēmums Claude/Nils** |
| **FF-014** | Vidējs (tehniskā parāda) | Bija fragmentēta parsēšana. | `lib/env-boolean.ts` + `lib/env-boolean.test.ts`; migrēti drošie slēdži. Atlikušie striktie bez trim - vēl lokāli. | **Aizvērts (2. solis)** |
| **FF-015** | Zems (miris kods) | `AI_EXTRACT_DISABLED`, `PROVIN_KB_EUR_ACTIVE`, vairāki `SHOW_*` UI karogi - vienmēr viena vērtība. | Dzēst ceļu, ja nav atgriešanās plāna, vai pārvietot uz env. | **lēmums Claude/Nils** |
| **FF-016** | Zems | `REVIEW_ASK_AUTO_DISABLED` un `IRISS_WAYBILL_AUTO` tikai `=== "1"` (asimetriski pret ieslēgšanu). | Vienot ar `REVIEW_ASK_AUTO_ENABLED` shēmu nākotnē. | 2. solis |
| **FF-017** | Zems (testi) | Nepilns testu pārklājums. | `env-boolean.test.ts` matrica + `feature-flags-audit.test.ts` FF-005/006; paplašinājums = **lēmums Claude/Nils**. | **Daļēji** |
| **FF-018** | Zems | `CSDD_PAID_AUTO_B2B_ENABLED` opt-out pret opt-in galvenajam slēdzim. | RUNBOOK adminā = **lēmums Claude/Nils**. | **Atvērts** |

## Nākamais solis (3.)

1. Lēmumi: FF-003, FF-007, FF-008, FF-009, FF-010, FF-011, FF-012, FF-013, FF-015, FF-016, FF-018.
2. Paplašināt `parseEnvBoolean` tikai kur apzināti nemaina uzvedību (vai mainīt ar Nila lēmumu).
3. Produkcijas env checklist Vercel (bez vērtību drukāšanas repo).

## Saistītie faili

- `lib/env-boolean.ts`, `lib/env-boolean.test.ts`, `lib/feature-flags-v2.ts`, `lib/feature-flags-audit.test.ts`
- `.env.example`
- `docs/tech-risk-v2.md`, `DEPLOY.md`