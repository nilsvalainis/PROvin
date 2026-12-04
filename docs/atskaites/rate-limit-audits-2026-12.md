# Publisko API maršrutu rate limit audits (2026-12)

Datums: 2026-12-04. Repo: PROvin (`main` koda stāvoklis audita laikā). Darba veids: tikai atskaite, kods nemainīts.

## Kopsavilkums

- **Apjoms:** `app/api/**` izņemot `app/api/admin/**` - **115** `route.ts` faili (viena rinda = viens HTTP maršruts ar iespējamām vairākām metodēm).
- **Rate limit maršrutā** (`checkRateLimit` vai `rate-limit-memory`): **37** maršruti. Pārējie paļaujas uz autentifikāciju (Bearer, cron secrets, partneru sesija, webhook paraksti), uzņēmuma loģiku (kredīti, ielūguma tokeni) vai nav ierobežotāji vispār.
- **Kopīgais mehānisms:** `lib/rate-limit.ts` - vispirms instances atmiņa (`lib/rate-limit-memory.ts`), tad fiksēts logs Upstash/Vercel KV (`UPSTASH_REDIS_REST_*` vai `KV_REST_*`). Redis kļūme **neaptur** pieprasījumus. Atslēgas ārējā glabātuvē ir SHA-256 hash (`provin:rl:…`). Atsevišķi: `lib/listing-peek-store.ts` (e-pasts/tālrunis 7 dienu cooldown), `lib/csp-report-store.ts` (Blob/Redis dienas budžets), `lib/vin-dekoders-plate.ts` (globāls CSDD dienas/mēneša griestis).
- **Augstākais publiskais risks bez admin sesijas:** `POST /api/listing-peek` (fona CSDD/e.csdd/LTAB, sludinājums, AI analīze, e-pasts), `POST /api/vin-dekoders` un `POST /api/checkout/mini-csdd` (CSDD), `POST /api/checkout*` (Stripe sesijas), `POST /api/webhooks/stripe` (pēc apmaksas masīvs fona darbs). Lielākajai daļai ir IP rate limit; **vājākais posms** - maršruti ar tikai `rate-limit-memory` (daudzinstances plūdi).
- **Partneru portāls:** sesijas autentifikācija; pasūtījumu un bulk API **nav** maršruta līmeņa rate limit (tikai maka/kredītu loģika un `BULK_VIN_MAX=20`).
- **Nav apvienota globālā rate limit middleware** (`middleware.ts` - tukšs attiecībā uz API).

**Ziņai: Andris**

---

## Metodoloģija

1. Saraksts: `find app/api -name route.ts ! -path '*/admin/*'`.
2. Katram failam: autentifikācija, `checkRateLimit` / alternatīvi ierobežotāji, ārējie izsaukumi (Stripe, SMTP, AI, CSDD/e.csdd, OneAuto/dīlera dati, Apify, Google Maps), riska līmenis (augsts / vidējs / zems).
3. Admin maršruti izlaisti (piem. `/api/ai/analyze` prasa `getAdminSession`).
4. **Riska līmenis** - kombinācija no (a) cik viegli sasniegt bez atslēgas, (b) cik dārgs viens veiksmīgs izsaukums, (c) cik stiprs rate limit.
5. Produkcija, maksas API un īstie dati **netika** izmantoti.

---

## Rate limit infrastruktūra (atsauce)

| Komponents | Vieta | Uzvedība |
|------------|-------|----------|
| Kopīgais limitētājs | `lib/rate-limit.ts:65-84` | `checkRateLimit(key, max, windowMs)` - atmiņa + Redis/KV |
| Tikai atmiņa | `lib/rate-limit-memory.ts:32+` | Be instances koplietošanas; Vercel scale-out apiet |
| IP avots | `lib/client-ip.ts` (izsauc maršrutos) | `getClientIpFromRequest` / `clientIp` |
| Listing peek kontakts | `lib/listing-peek-store.ts:65,290-321` | 7 dienu cooldown uz e-pastu/tālruni (Blob/fs) |
| VIN dekoderis CSDD globāli | `lib/vin-dekoders-plate.ts:26,34` | `DECODER_CSDD_DAILY_CAP=200`, mēneša griesti |
| CSP ziņojumi | `lib/csp-report-store.ts:15-17,62-67` | 300 Blob rakstījumi/instance/dienā, max 300 lauki |
| Statistika VIN dekoderim | `lib/vin-check-stats-store.ts` (izsauc `vin-dekoders/route.ts`) | Notikumi bez VIN/numura |

**Logi:** lielākoties `console.info` / `console.error`; `vin-dekoders` raksta statistikā (`recordVinCheckEvent`). Atsevišķa rate-limit audit tabula nav.

---

## Statistika pēc riska

| Risks | Skaits (apt.) | Piezīme |
|-------|---------------|---------|
| Augsts | 18 | Stripe checkout, listing-peek, CSDD publiskie, webhook, partneru pasūtījumi/maks |
| Vidējs | 35 | Bearer/cron bez RL, e-pasta sūtīšana, CTR ingest ar AI, IRISS worker API |
| Zems | 62 | Analītika, tokenizētas saites, cron bez ārējiem izsaukumiem, lasīšana |

---

## Pilns maršrutu reģistrs

Leģenda: **RL** = rate limit maršrutā; **Auth** = kas aizsargā; **Maksas** = iespējams izmaksu POST; **R** = risks.

### Analītika un CSP

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/ad-visit` | POST | Nav | Jā: `ad-visit:{ip}` 40/10 min, **tikai atmiņa** (`route.ts:15`) | Nav | Zems |
| `/api/blog-views` | POST | Nav | Jā: `blog-view:{ip}:{slug}` 40/10 min, **atmiņa** (`route.ts:32`) | Nav | Zems |
| `/api/blog-comments` | POST | Nav | Jā: `blog-comment:{ip}` 8/15 min Redis+atmiņa (`route.ts:28`) | Nav (glabātne) | Zems |
| `/api/sample-report-click` | POST | Nav | Jā: `sample-report-click:{ip}` 30/10 min **atmiņa** (`route.ts:14`) | Nav | Zems |
| `/api/csp-report` | POST | Nav | Nē maršrutā; glabātnē budžets (`csp-report-store.ts:15-17`) | Blob/KV rakstīšana | Vidējs |
| `/api/ctr/ingest` | POST | Bearer `CTR_INGEST_TOKEN` | Nē | `finalize` - AI komentāri, pasūtījuma ievade (`route.ts:10-17`) | Vidējs |

### VIN dekoderis un mini CSDD

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/vin-dekoders` | POST | Nav | Jā: IP burst/day VIN un plate (`route.ts:22-48`, `39-48`) | Numurzīme: **CSDD** (`fetchCsddTechDataCounted`); globāli `decoderCsddBlocked` | Augsts |
| `/api/vin-dekoders/event` | POST | Nav | Jā: `vin-dekoders-event:{ip}` 30/10 min (`event/route.ts:13`) | Nav | Zems |
| `/api/checkout/mini-csdd` | POST | Nav | Jā: `mini-csdd:{ip}` 40/10 min (`route.ts:48`); pārsniegšanā atgriež `normal` bez 429 | **CSDD**; 6 h VIN kešs instance atmiņā | Augsts |

### Ātrais vērtējums un operatora pasūtījums

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/listing-peek` | POST | Nav | Jā: burst 5/15 min + day 3/24 h IP (`route.ts:79-87`); store e-pasts/tālrunis 7 d (`listing-peek-store.ts:65`) | E-pasts adminam; `runQuickEvalAuto` - CSDD, e.csdd, LTAB, sludinājums, AI (`route.ts:102-104`, `quick-eval-auto.ts`) | **Augsts** |
| `/api/operator-order` | POST | `operatorKey` env (`operator-order-auth`) | Jā: `operator-order:{ip}` 20/10 min (`route.ts:53`) | Bezmaksas VIN SCAN, Dropbox mape; nav tieša Stripe | Vidējs |
| `/api/provin-select-consultation` | POST | Nav (ja feature ieslēgts) | Jā: `provin_select:{ip}` 8/15 min (`route.ts:24`) | SMTP adminam (`route.ts:3`) | Vidējs |

### Checkout un Stripe

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/checkout` | POST | Nav | Jā: `checkout:{ip}` 40/10 min (`route.ts:67`) | **Stripe** Checkout sesija | Augsts |
| `/api/checkout/test-pricing` | POST | `guardTestPricingCheckout` | Jā: `checkout-test-pricing:{ip}` 40/10 min **tikai atmiņa** (`test-pricing/route.ts:53`) | **Stripe** | Augsts |
| `/api/checkout/upsell` | POST | Token/ sesijas loģika failā | Jā: `upsell:{ip}` 20/10 min (`upsell/route.ts:92`) | **Stripe** | Augsts |
| `/api/checkout/partner` | POST | Partneru sesija | Nē | Slēgts 410 (`partner/route.ts:20`) | Zems |
| `/api/checkout/partner/topup` | POST | Partneru sesija | Jā: `checkout-partner-topup:{ip}` 30/10 min (`topup/route.ts:27`) | **Stripe** maka papildināšana | Augsts |
| `/api/business-link/checkout` | POST | Biznesa saites token | Jā: IP 20/10 min + token hash 30/10 min (`checkout/route.ts:39,55`) | **Stripe** | Augsts |
| `/api/client-link/checkout` | POST | Klienta saites token | Jā: IP 20/10 min + token hash 30/10 min (`checkout/route.ts:32,48`) | **Stripe** | Augsts |
| `/api/webhooks/stripe` | POST | Stripe paraksts `constructEvent` (`route.ts:618-638`) | Nē (standarts webhookiem) | E-pasti, CSDD paid auto, OneAuto/dīlera job, Meta CAPI, u.c. (`route.ts` fulfill) | **Augsts** |
| `/api/invoice/download` | GET | Cookie `paldies` vai parakstīts `?t=` | Nē | PDF ģenerēšana/ Blob lasīšana | Vidējs |

### Partneru portāls (`/api/partner/*`)

Visi ar aktīvu partnera sesiju, ja nav norādīts citādi.

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/partner/lead` | POST | Nav + Turnstile | Jā: `partner-lead:{ip}` 5/10 min (`lead/route.ts:17`) | Admin e-pasts | Vidējs |
| `/api/partner/login` | POST | Turnstile | Jā: IP 20/15 min + konts 10/15 min (`login/route.ts:44-52`) | Nav | Vidējs |
| `/api/partner/register` | POST | B2B invite token | Jā: `partner-register:{ip}` 12/15 min (`register/route.ts:31`) | Verifikācijas e-pasts | Vidējs |
| `/api/partner/verify` | POST | Nav | Jā: `partner-verify:{ip}` 30/15 min | Nav | Zems |
| `/api/partner/verify/resend` | POST | Nav | Jā: 6/15 min | Verifikācijas e-pasts | Vidējs |
| `/api/partner/password/forgot` | POST | Nav | Jā: IP 6/15 min | E-pasts (vienmēr `ok: true`) | Vidējs |
| `/api/partner/password/reset` | POST | Nav | Jā: 12/15 min | Nav | Zems |
| `/api/partner/me` | PATCH | Sesija | Jā: `partner-me-patch:{ip}` 20/15 min | Nav | Zems |
| `/api/partner/me/email` | PATCH | Sesija | Jā: 5/15 min | Nav | Zems |
| `/api/partner/me/password` | PATCH | Sesija | Jā: 8/15 min | Nav | Zems |
| `/api/partner/session` | DELETE | Sesija (clear) | Nē | Nav | Zems |
| `/api/partner/credits` | GET | Sesija | Nē | Nav | Zems |
| `/api/partner/archive` | GET | Sesija | Nē | Nav | Zems |
| `/api/partner/business-poga` | * | Sesija | Nē | Nav | Zems |
| `/api/partner/invoice/[sessionId]` | GET | Sesija | Nē | Nav | Zems |
| `/api/partner/report/[sessionId]` | GET | Sesija | Nē | Nav | Zems |
| `/api/partner/orders` | POST | Sesija | **Nē** | Kredītu debets, pasūtījuma pipeline (CSDD/dīlera fona) | **Augsts** |
| `/api/partner/orders/bulk` | POST | Sesija | **Nē** (max 20 VIN kodā) | Kā viens pasūtījums x N | **Augsts** |
| `/api/partner/orders/bulk-check` | POST | Sesija | Nē | Nav tieša pirkuma | Vidējs |
| `/api/partner/wallet` | GET | Sesija | Nē | Nav | Zems |
| `/api/partner/wallet/purchase` | POST | Sesija | Jā: `partner-wallet-buy:{ip}` 60/10 min | Maka debets, dīlera/OneAuto fona | Augsts |
| `/api/partner/wallet/bulk` | POST | Sesija | Jā: 20/10 min | Maka produkti bulk | Augsts |
| `/api/partner/wallet/raw/[orderId]` | GET | Sesija | Nē | Lasīšana (OneAuto RAW) | Vidējs |

### B2B demo (`/api/b2b-demo/*`)

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/b2b-demo/bootstrap` | POST | Nav | Jā: 5/15 min (`bootstrap/route.ts:13`) | Sēklas dati | Vidējs |
| `/api/b2b-demo/login` | POST | Nav | Jā: 20/15 min (`login/route.ts:14`) | Nav | Vidējs |
| `/api/b2b-demo/logout` | POST | Sesija | Nē | Nav | Zems |
| `/api/b2b-demo/me` | GET | Sesija | Nē | Nav | Zems |
| `/api/b2b-demo/orders` | GET/POST | Sesija | Nē | Demo dati, nav īstu pirkumu | Vidējs |
| `/api/b2b-demo/orders/[id]` | * | Sesija | Nē | Nav | Zems |
| `/api/b2b-demo/orders/[id]/history` | GET | Sesija | Nē | Nav | Zems |
| `/api/b2b-demo/orders/[id]/pdf` | GET | Sesija | Nē | PDF | Zems |
| `/api/b2b-demo/orders/[id]/offer/[offerId]/pdf` | GET | Sesija | Nē | PDF | Zems |
| `/api/b2b-demo/settings` | GET/PATCH | Sesija | Nē | Nav | Zems |
| `/api/b2b-demo/users` | * | Sesija (+ admin gate dažās darbībās) | Nē | Nav | Vidējs |
| `/api/b2b-demo/auction-sessions` | * | Sesija | Nē | Nav | Zems |

### Klienta / IRISS publiskās saites

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/atskaite/[token]` | GET | Parakstīts URL tokens | Jā: `client-report-link-pdf:{ip}` 30/10 min (`route.ts:28`) | PDF no glabātves | Vidējs |
| `/api/izvele/[token]` | POST | Izsoles saites tokens | Jā: `auction-archive-choice:{ip}` 20/10 min (`route.ts:55`) | E-pasts / glabātne | Vidējs |
| `/api/izvele/[token]/foto/[n]` | GET | Tokens + IP | Jā: 120/10 min (`foto/route.ts:18`) | Blob attēli | Zems |
| `/api/iriss-offer-link/respond` | POST | Piedāvājuma tokens | Jā: IP 20/10 min + token hash 12/10 min (`respond/route.ts:32,44`) | Push/e-pasts (loģika failā) | Vidējs |
| `/api/iriss-piedavajums/respond` | POST | Tokens | Jā: IP 20/10 min; token 12/10 min; jautājums 5/h (`respond/route.ts:50,67,82`) | Paziņojumi | Vidējs |

### IRISS worker API (`/api/iriss/*`) - Bearer `IRISS_AIVARS_API_TOKEN`

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/iriss/aivars/ttr` | * | Bearer | Nē | Nav | Vidējs |
| `/api/iriss/aivars/waybill-plates` | * | Bearer | Nē | CSDD dati atgriešana | Vidējs |
| `/api/iriss/aivars/waybill-requests` | * | Bearer | Nē | CSDD/serviss (izveide) | Vidējs |
| `/api/iriss/aivars/waybill-requests/[id]` | * | Bearer | Nē | Lasīšana | Zems |
| `/api/iriss/aivars/waybill-requests/[id]/claim` | POST | Bearer | Nē | Nav | Vidējs |
| `/api/iriss/aivars/waybill-requests/[id]/release` | POST | Bearer | Nē | Nav | Zems |
| `/api/iriss/aivars/waybill-requests/[id]/events` | POST | Bearer | Nē | Nav | Zems |
| `/api/iriss/aivars/waybill-requests/[id]/result` | POST | Bearer | Nē | CSDD rezultātu ieraksts | Vidējs |
| `/api/iriss/aivars/waybill-requests/[id]/status` | GET | Nav skaidrs - īss fails | Nē | Pārbaudīt kodu | Vidējs |
| `/api/iriss/csdd-registrs` | * | Bearer | Nē | CSDD reģistra imports | Vidējs |
| `/api/iriss/logistics/cars` | * | Bearer | Nē | Nav ārēju maksu | Vidējs |
| `/api/iriss/logistics/documents` | * | Bearer | Nē | Nav | Vidējs |
| `/api/iriss/pavadzimes/sync` | POST | `x-sync-secret` | Nē | Dropbox sync | Vidējs |

### Relay callbacks un PDF inbox (Bearer / paraksti)

| Maršruts | Met. | Auth | Rate limit | Maksas izsaukumi | R |
|----------|------|------|------------|------------------|---|
| `/api/autodna/relay-callback` | POST | `AUTODNA_RELAY_TOKEN` | Nē | AutoDNA pirkuma stāvoklis (no releja) | Vidējs |
| `/api/carvertical/relay-callback` | POST | Bearer token | Nē | CarVertical | Vidējs |
| `/api/carvertical/login-code` | POST | Bearer | Nē | Nav tieša maksājuma | Zems |
| `/api/ltab/relay-callback` | POST | Bearer | Nē | LTAB | Vidējs |
| `/api/traficom/relay-callback` | POST | Bearer | Nē | Traficom | Vidējs |
| `/api/ecsdd/relay-callback` | POST | `ECSDD_RELAY_TOKEN` | Nē | e.csdd automatizācija | Vidējs |
| `/api/ecsdd/paid-sms` | GET/POST | `ECSDD_PAID_API_TOKEN` | Nē | e.csdd SMS saites ģenerēšana | Augsts |
| `/api/ecsdd/pdf-inbox` | POST | `CSDD_PDF_INBOX_TOKEN` | Nē | PDF parsēšana, pasūtījuma piesaiste | Vidējs |
| `/api/carfax/pdf-inbox` | POST | Bearer inbox token | Nē | CARFAX PDF | Vidējs |
| `/api/webhooks/dropbox-pavadzimes` | GET/POST | HMAC `X-Dropbox-Signature` | Nē | Dropbox API (sync) | Vidējs |

### Cron (`Authorization: Bearer CRON_SECRET` vai papildu secrets)

Visi: **nav** maršruta `checkRateLimit`; piekļuve tikai ar noslēpumu. Risks galvenokārt **kļūdaina/ noplūdusi atslēga** vai atkārtots Vercel cron.

| Maršruts | Maksas / smags darbs | R |
|----------|---------------------|---|
| `/api/cron/csdd-paid-auto` | CSDD maksas | Augsts |
| `/api/cron/dealer-data-sweep` | OneAuto/CSDD | Augsts |
| `/api/cron/order-auto-intake` | CSDD, imports | Augsts |
| `/api/cron/order-listing-history-retry` | Relejs/Apify risk | Vidējs |
| `/api/cron/iriss-marketplace-auto` | Apify | Vidējs |
| `/api/cron/izmaksas-snapshots` | Stripe/Vercel/Anthropic/Apify **lasīšana** | Zems |
| `/api/cron/morning-summary` | E-pasts/push | Vidējs |
| `/api/cron/unpaid-orders-remind` | E-pasts | Vidējs |
| `/api/cron/review-ask` | E-pasts | Vidējs |
| `/api/cron/iriss-waybill-reminders` | Paziņojumi | Vidējs |
| `/api/cron/termini-atgadinajumi` | Push | Zems |
| `/api/cron/auction-archive-remind` | E-pasts | Vidējs |
| `/api/cron/business-poga-digest` | E-pasts | Zems |
| `/api/cron/admin-audit-sla-warning` | E-pasts/Telegram | Zems |
| `/api/cron/admin-drafts-daily-backup` | Glabātne | Zems |
| `/api/cron/contradiction-dismissed-digest` | Push | Zems |
| `/api/cron/contradiction-feedback-weekly` | Push | Zems |
| `/api/cron/dealer-coverage-refresh` | Ārējie avoti | Vidējs |
| `/api/cron/iriss-listings-daily-sync` | Dropbox/sync | Vidējs |
| `/api/cron/iriss-marketplace-ttl` | Datu tīrīšana | Zems |
| `/api/cron/iriss-offer-deadlines` | Paziņojumi | Zems |
| `/api/cron/iriss-autoparks-registrs` | CSDD reģistrs | Vidējs |
| `/api/cron/quick-eval-cleanup` | Datu tīrīšana | Zems |
| `/api/cron/vin-memory-*` (4 maršruti) | Atmiņas/indekss, bez pirkumiem | Zems |
| `/api/cron/vin-scan-canary` | Veselības pārbaude | Zems |

### Citi

| Maršruts | Met. | Auth | Rate limit | Maksas | R |
|----------|------|------|------------|--------|---|
| `/api/ai/analyze` | POST | **Admin sesija** | Nē | Groq AI | Nav šajā auditā (admin) |

---

## Maršruti bez `checkRateLimit` (apkopojums)

**Pilnīgi publiski (bez autentifikācijas):** tikai `/api/csp-report` (pārējiem vai nu RL, vai tokeni/captcha).

**Partneru sesija, bez RL:** `orders`, `orders/bulk`, `orders/bulk-check`, `wallet/raw`, lasīšanas maršruti - riska kontrole caur kredītiem/maku, nevis IP.

**Bearer/cron/webhook:** apzināti bez RL; paļaujas uz noslēpumu rotāciju un Stripe/Dropbox parakstiem.

---

## Ieteikumi (prioritātes secībā, ar failu:rinda)

1. **Kopīgs Redis limits checkout testa plānam** - aizvietot `rate-limit-memory` ar `lib/rate-limit`, lai 40/10 min būtu visās instancēs. `app/api/checkout/test-pricing/route.ts:5,53`
2. **Tas pats analītikai** - `app/api/blog-views/route.ts:5,32`, `app/api/ad-visit/route.ts:3,15`, `app/api/sample-report-click/route.ts:3,14`
3. **Partneru pasūtījumu spam** - pievienot `checkRateLimit` uz `partnerId` (piem. 30/10 min) papildus IP. `app/api/partner/orders/route.ts:43`, `app/api/partner/orders/bulk/route.ts:46`
4. **Mini CSDD limita signāls** - pārsniegšanā atgriezt 429 vai vismaz neizsaukt CSDD (šobrīd `normal()` maskē). `app/api/checkout/mini-csdd/route.ts:48-49`
5. **CSP plūdi** - IP limits pirms `recordCspReport`. `app/api/csp-report/route.ts:10` (pēc `MAX_BYTES` pārbaudes)
6. **Rēķina PDF brute-force** - IP limits pie autorizācijas. `app/api/invoice/download/route.ts:35`
7. **Paroles atjaunošanas e-pasta sprādziens** - limits uz e-pasta hash (papildus IP). `app/api/partner/password/forgot/route.ts:32`
8. **Bearer inbox API** - viegls RL uz IP vai token bucketing (ecsdd paid-sms, pdf-inbox, ctr ingest). `app/api/ecsdd/paid-sms/route.ts:19`, `app/api/ecsdd/pdf-inbox/route.ts:38`, `app/api/ctr/ingest/route.ts:20`
9. **IRISS Aivars worker** - RL uz Bearer (piem. 120/min). `app/api/iriss/aivars/waybill-requests/route.ts` (kopīgs middleware/helper `lib/iriss-aivars-api-token.ts`)
10. **B2B demo rakstīšana** - POST/PATCH limits uz sesijas ID. `app/api/b2b-demo/orders/route.ts:25`
11. **Dokumentācija operācijām** - env checklist: `UPSTASH_REDIS_REST_*` produkcijā obligāts visiem augsta riska publiskajiem POST. `lib/rate-limit.ts:20-24`
12. **Listing peek** - apsvērt RL arī uz normalizēta e-pasta hash (papildus IP), lai apietu mobilā operatora NAT. `app/api/listing-peek/route.ts:79-87` un `lib/listing-peek-store.ts:290`

---

## Kas netika darīts

- Koda izmaiņas, merge, deploy, produkcijas izsaukumi.
- Admin maršrutu (`app/api/admin/**`) detalizācija - atsevišķs audits, ja vajadzīgs.
- Vercel Edge / Firewall konfigurācija (ārpus repo).

---

## Atsauce uz iepriekšējiem auditiem

Saistīts: `docs/perf-audit.md` (veiktspēja, ne rate limit). Šis dokuments ir specifisks **publisko API** aizsardzības kartēšanai.