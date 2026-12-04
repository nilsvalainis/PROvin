# API atbilžu formas audits (API-001+)

Datums: 2026-12-04 (atjaunināts 2. solis). Apjoms: `app/api/**` un klienta `fetch` parsēšana (`components/**`, `lib/*-client.ts`).

**2. solis (PR #1755):** laboti tikai **drošie** atradumi (`lib/api-client-response.ts`, servera detaļu norobežošana, API-027..030). **Lēmums** un API-003/004/025 paliek atvērti. Atvērto parādu skaits: `API_RESPONSE_SHAPE_KNOWN_DEBT_COUNT = 25` (`lib/api-response-shape-audit.test.ts`).

## Saistītie auditi (nedublēt)

Šis dokuments skatās **JSON/HTML ķermeņa formu**, **HTTP statusa atbilstību saturam** un **klienta parsēšanu**. Šos jautājumus šeit apzināti neatkārtojam:

| Temats | Kur skatīties |
|--------|----------------|
| Rate limit **infrastruktūra** (Upstash/KV, env, instances atmiņa) | `docs/audits-2026-10/darba-uzdevums.md`, `docs/audits-2026-10/nakts-atskaite-2026-10-28.md` |
| VIN SCAN / webhook **laika budžeti** un `after()` | `docs/audits-2026-11/vin-scan-fable.md` |
| Plānotie `docs/audits/` faili par **kļūdu apstrādi**, **rate limit shēmu** un **webhookiem** | Atvērt, kad parādās repo (šis audits tiem ir blakus, ne aizstājējs) |

Daļējs admin AI standarts jau eksistē: `lib/admin-ai-client-errors.ts` (`parseAdminAiResponse`, `formatAdminAiFetchError`).

## Mērķa virziena kopsavilkums (lēmumi vēl nav pieņemti)

1. Mašīnkodi (`error: "rate_limited"`) publiskajām/B2B API; cilvēciskas frāzes UI tulkojumos vai `detail` tikai admin.
2. Viena kļūdas enveide: `{ error: string, errors?: string[], detail?: string }` vai skaidri dokumentēts `{ ok: false, error }` apakšdomēniem.
3. Klientam: `readJsonSafe(res)` (`lib/api-client-response.ts`), tad `apiResponseFailed` / `parseApiError`.
4. Iekšējās detaļas (stack, `extractLog`, ārējā API teksts) nekad publiskajā/admin JSON, izņemot apzinātu admin `detail` bez noslēpumiem.

---

## Atradumi

### API-001

- **Statuss:** Labots (2. solis). `503` + `{ error: "load_failed" }`; klients jau skatījās `res.ok`.
- **Vieta:** `app/api/partner/business-poga/route.ts:17`
- **Risks:** vidējs. Kļūda ar HTTP 200 (`error: "load_failed"`), kamēr `enabled: true` un tukšs `rows`.
- **Ieteikums:** Atgriezt `503` ar `{ error: "load_failed" }` vai `{ ok: false, error: "load_failed" }`; kabineta UI jāskatās statusam, ne tikai `rows.length`.
- **Drošība:** droši (kontrakta precizējums).

### API-002

- **Vieta:** `app/api/partner/orders/bulk/route.ts:241-246`
- **Risks:** zems. Daļējs panākums: `{ ok: true, accepted, failed }` vienmēr ar 200, arī ja `failed.length > 0`.
- **Ieteikums:** Dokumentēt kā apzinātu “multi-status” vai ieviest `207` / `ok: "partial"`; klientam obligāti lasīt `failed`.
- **Drošība:** lēmums (produkta līgums).

### API-003

- **Vieta:** serveris `app/api/partner/orders/route.ts:128` (`no_credits`), `app/api/partner/wallet/bulk/route.ts:115` (`insufficient`); klients `components/b2b/B2bPartnerBulkVin.tsx:265-375`, `B2bPartnerWalletHome.tsx:380`
- **Risks:** vidējs. Viens domēns (B2B kredīti/maks) izmanto divus kodus uz 402; klients dublē abus.
- **Ieteikums:** Vienots kods, piem. `no_credits` visur; papildlaukus `have`/`need` vai `balanceCents`/`needCents` saglabāt.
- **Drošība:** droši.

### API-004

- **Vieta:** `app/api/partner/orders/bulk/route.ts:139` vs `app/api/partner/orders/route.ts:128`
- **Risks:** zems. Bulk 402 ietver `have`/`need`, vienīgā pasūtījuma ceļš - tikai `error`.
- **Ieteikums:** Vienādi papildlauki abos 402 atbildēs.
- **Drošība:** droši.

### API-005

- **Vieta:** serveris `app/api/checkout/route.ts:133`, `app/api/operator-order/route.ts:99`; klients `components/home/ProvinSelectSection.tsx:156-164`, `components/pricing/ProvinPricingHero.tsx:261-269`
- **Risks:** zems. Validācijai `{ error, errors[] }`; daļa klientu lasa abus, citur tikai `error`.
- **Ieteikums:** Checkout ceļos vienot `errors[0]` ar `error`; dokumentēt obligāto lauku.
- **Drošība:** droši.

### API-006

- **Vieta:** `app/api/checkout/route.ts:81-199` (tulkojumu `copy.errors.*`), `app/api/checkout/test-pricing/route.ts:65-84` (tiešas latviešu virknes `error` laukā)
- **Risks:** vidējs. Vienā produktu ģimenē kļūdas vienā gadījumā ir mašīnkodi, otrā - gatavs LV teksts.
- **Ieteikums:** Vai nu visur kodi + `messages/`, vai visur lokalizēts teksts; nejaukt abus bez `errorCode`.
- **Drošība:** lēmums.

### API-007

- **Vieta:** `app/api/admin/login/route.ts:44-76` (LV teksts `error`), `app/api/partner/login/route.ts:18` (`rate_limited`)
- **Risks:** zems. Admin vs partneris: atšķirīga `error` semantika (cilvēks pret kodu).
- **Ieteikums:** Atstāt atšķirīgi, bet dokumentēt “audience” noteikumu; admin UI var turēt LV tieši JSON.
- **Drošība:** lēmums.

### API-008

- **Vieta:** `app/api/blog-comments/route.ts:12-20` (angļu teikumi `error` laukā)
- **Risks:** zems. Nesaskaņa ar pārējo API (`invalid_json`, `rate_limited`).
- **Ieteikums:** Kodi + UI tulkojums vai LV kodi atbilstoši publiskajai lapai.
- **Drošība:** droši.

### API-009

- **Vieta:** `app/api/iriss-piedavajums/respond/route.ts:51-68` (`error: "rate"`), salīdzināt ar `app/api/vin-dekoders/route.ts:82` (`rate_limited`)
- **Risks:** vidējs. Publiskajā IRISS `/p/d/` cits rate kods nekā dekoderī.
- **Ieteikums:** Vienot uz `rate_limited` (vai vismaz alias dokumentācijā).
- **Drošība:** droši.

### API-010

- **Vieta:** `app/api/iriss-offer-link/respond/route.ts:23-33` (rate limit → `404` + `{ ok: false }` bez `error`)
- **Risks:** zems. Drošība pret uzbrukumu, bet klientam neizšķirams no “nav linka”.
- **Ieteikums:** Saglabāt slēpjumu, bet salīdzināt ar `iriss-piedavajums` (API-009); vienota iekšējā politika.
- **Drošība:** lēmums (drošība vs diagnostika).

### API-011

- **Vieta:** `app/api/listing-peek/route.ts:81-98` (`rate_limited`, `ip_rate_limited`, `contact_rate_limited`)
- **Risks:** zems. Vairāki kodi vienam laukam; klients šobrīd grūti grupē.
- **Ieteikums:** Vai viens `rate_limited` + `reason`, vai dokumentēta karte UI.
- **Drošība:** lēmums.

### API-012

- **Vieta:** relay `app/api/traficom/relay-callback/route.ts:25` u.c. (`{ ok: false, error }`), partneris `app/api/partner/archive/route.ts:11` (`{ error }` bez `ok`)
- **Risks:** zems. Mašīna pret mašīnu; atšķirīgas konvencijas starp relay un kabinetu.
- **Ieteikums:** Atstāt atdalītus domēnus, bet definēt divas īsas shēmas dokumentā “Relay” un “Partner”.
- **Drošība:** lēmums.

### API-013

- **Vieta:** `app/api/b2b-demo/login/route.ts:36-40` (`ok: true` + lauki), `app/api/partner/login/route.ts` (bez `ok`, sesija cookie)
- **Risks:** zems. Demo atgriež `ok`, īstais partneris - ne.
- **Ieteikums:** Demo var paturēt `ok`; atzīmēt kā izņēmumu demo.provin.lv.
- **Drošība:** droši (dokumentācija).

### API-014

- **Vieta:** `app/api/sample-report-click/route.ts:17`, `app/api/blog-views/route.ts:35` (`{ ok: false, error }`) vs partner `lead/route.ts` (`{ error }`)
- **Risks:** zems. Analytics mikroroute ar `ok`, pārējā publika - bez `ok`.
- **Ieteikums:** Vai nu visi analytics ar `ok`, vai neviens; šobrīd nav kritisks.
- **Drošība:** droši.

### API-015

- **Statuss:** Labots (2. solis). `extractLog` tikai servera logā / melnraksta meta; HTTP atbilde bez `extractLog`.
- **Vieta:** `app/api/admin/reports/ai-extract/route.ts:324` (`extractLog` 502 atbildē)
- **Risks:** augsts. Iekšējs žurnāls nonāk pārlūkā (failu stadijas, kļūdu fragmenti).
- **Ieteikums:** `extractLog` tikai servera logā; klientam `error` + īss `detail`.
- **Drošība:** droši.

### API-016

- **Statuss:** Labots (2. solis). Klientam tikai `error` kodi, bez `detail` no izņēmumiem.
- **Vieta:** `app/api/admin/iriss-pasutijumi/[id]/route.ts:52-54, 81-86, 115-117`
- **Risks:** vidējs. `detail` ar `e.message` (līdz 400 rakstzīmēm) admin API.
- **Ieteikums:** Statiski kodi (`invalid_json`, `write_threw`); `detail` tikai zināmiem, drošiem iemesliem.
- **Drošība:** droši.

### API-017

- **Statuss:** Labots (2. solis). `message` ar stack/saturs noņemts; admin UI tulkojums pēc `error` koda.
- **Vieta:** `app/api/admin/report-pdf/upload/route.ts:47`, `app/api/admin/report-pdf/route.ts:32-48` (`message` ar exception tekstu)
- **Risks:** vidējs. Iespējama iekšēja implementācijas informācija admin UI.
- **Ieteikums:** Kā API-016; `message` aizstāt ar kodu + LV tulkojumu UI.
- **Drošība:** droši.

### API-018

- **Statuss:** Labots (2. solis). `parse_failed` / `upstream_error` bez neapstrādāta exception teksta; LV `detail` tikai zināmiem gadījumiem.
- **Vieta:** `app/api/admin/reports/parse-pdf/route.ts:168-172`, `app/api/admin/sources/joj/route.ts:99` (`detail` / upstream `msg`)
- **Risks:** vidējs. Admin AI/avotu ceļš var atdot ārējā servisa tekstu `detail`.
- **Ieteikums:** Mapēt uz iekšējiem kodiem; pilnu tekstu tikai logā.
- **Drošība:** droši.

### API-019

- **Statuss:** Labots (2. solis). `B2bDemoAuctionSessionError` -> `error: e.code`.
- **Vieta:** `app/api/b2b-demo/auction-sessions/route.ts:60` (`error: e.message`)
- **Risks:** vidējs. Izņēmuma vārds tieši klientam.
- **Ieteikums:** `error: "request_failed"` + logs.
- **Drošība:** droši.

### API-020

- **Statuss:** Labots (2. solis). Tikai `{ error: "sweep_failed" }`.
- **Vieta:** `app/api/cron/dealer-data-sweep/route.ts:129` (`detail: e.message` cron atbildē)
- **Risks:** zems. Aizsargāts ar cron secret, bet forma nav konsekventa ar citiem cron.
- **Ieteikums:** Tikai `{ error: "sweep_failed" }`; detaļas logā.
- **Drošība:** droši.

### API-021

- **Vieta:** `app/api/checkout/route.ts:81`, `app/api/checkout/partner/topup/route.ts:57`, `app/api/checkout/upsell/route.ts:83` (Stripe nav konfigurēts → HTTP **500**)
- **Risks:** zems. Konfigurācijas trūkums izskatās kā servera avārija, ne klienta kļūda.
- **Ieteikums:** `503` + kods `payments_unavailable`.
- **Drošība:** lēmums (monitoring interpretācija).

### API-022

- **Vieta:** `app/api/vin-dekoders/route.ts:88` (`quota` + 503), `88:82` (`rate_limited` + 429); klients `components/vin-decoder/VinDecoderTool.tsx:221-223`
- **Risks:** zems. Divi ierobežojumu veidi atšķirīgos statusos; klients abi apstrādā.
- **Ieteikums:** Dokumentēt; iespējams `retryAfterSec` arī `quota` atbildei.
- **Drošība:** droši.

### API-023

- **Vieta:** `app/api/admin/ai/fact-check/route.ts:108` (HTTP 200, `aiSkipped: guard.error`, nav `error` lauka)
- **Risks:** zems. Apzināts “mīksts” atteikums; citi AI route atgriež 4xx.
- **Ieteikums:** Dokumentēt kā fact-check specifiku; nelikt klientam interpretēt kā HTTP kļūdu.
- **Drošība:** lēmums.

### API-024

- **Vieta:** `422` tikai dažos admin route: `app/api/admin/reports/ai-extract/route.ts:222`, `app/api/admin/iriss-offer-seed/from-link/route.ts:55`, `app/api/admin/dealer-data/route.ts:101`, `app/api/admin/carfax/inbox/route.ts:51`; pārējie validācijai `400`
- **Risks:** vidējs. Semantiska neskaidrība (`400` vs `422`).
- **Ieteikums:** Izvēlēties vienu validācijas statusu produktam vai RFC 4918 stila shēmu admin.
- **Drošība:** lēmums.

### API-025

- **Vieta:** `app/api/webhooks/stripe/route.ts:620-689` (`{ received: true }`, `{ error: "dedupe_unavailable" }`, `{ error: "Webhook paraksts: …" }`)
- **Risks:** vidējs (ārēja integrācija). Jaukti kodi un cilvēciskas virknes; daļa kļūdu atgriež 500 Stripe retry.
- **Ieteikums:** Skatīt atsevišķo webhook auditu (`docs/audits/`, kad būs); šeit tikai atzīmēts: **forma nav vienota ar JSON API**.
- **Drošība:** lēmums.

### API-026

- **Vieta:** 204 bez JSON: `app/api/vin-dekoders/event/route.ts`, `app/api/admin/order-draft/client-event/route.ts`, `app/api/csp-report/route.ts`; klients `lib/admin-workspace-client-signal.ts:57-60`, `components/vin-decoder/VinDecoderTool.tsx:98-99`
- **Risks:** zems. `sendBeacon`/`fetch` bez `res.json()` - pareizi; ja kāds klients sāks lasīt JSON, salūzīs.
- **Ieteikums:** Dokumentēt “beacon/204” sarakstu; aizliegt `json()` uz šiem URL.
- **Drošība:** droši.

### API-027

- **Statuss:** Labots (2. solis). `readJsonSafe` + `body.error` / `res.ok`.
- **Vieta:** klients `components/b2b/B2bPartnerVerifyEmail.tsx:27-29`
- **Risks:** vidējs. Tikai `res.ok`; `body.error` (`invalid_token`, `rate_limited`) netiek izmantots.
- **Ieteikums:** Lasīt JSON arī kļūdām; rādīt atšķirīgu copy, kur iespējams.
- **Drošība:** droši.

### API-028

- **Statuss:** Labots (2. solis). `readJsonSafe`, `apiResponseFailed`, `formatAdminAiFetchError`.
- **Vieta:** klients `components/admin/iriss-piedavajumi/PdImportPanel.tsx:39-40`
- **Risks:** vidējs. Ignorē `res.status` (401/500); tikai `data.ok` un `data.message`.
- **Ieteikums:** `if (!res.ok || !data.ok)`; izmantot `data.error` / `formatAdminAiFetchError` stilu.
- **Drošība:** droši.

### API-029

- **Statuss:** Labots (2. solis). `readJsonSafe` GET un POST ceļos.
- **Vieta:** klients `components/admin/vin-scan-v4/useVinScanTraficom.ts:36` (`await res.json()` bez `catch`); salīdzināt ar `useVinScanSmartId.ts:64` (ar `catch`)
- **Risks:** vidējs. HTML kļūdlapa vai tukša atbilde var mest un lauzt UI.
- **Ieteikums:** Vienots `.json().catch(() => null)` + statusa pārbaude.
- **Drošība:** droši.

### API-030

- **Statuss:** Labots (2. solis). `readJsonSafe` + `res.ok` PATCH/upload/geocode/pickup ceļos.
- **Vieta:** klients `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:258-355` (vairāki `await res.json()` bez `catch` un bez `res.ok` pirms interpretācijas)
- **Risks:** vidējs. Tas pats patterns kā API-029 admin IRISS loģistikā.
- **Ieteikums:** Kopīgs `parseJsonResponse(res)` helper `lib/` (ne komponentē).
- **Drošība:** droši.

### API-031

- **Vieta:** klients `components/b2b/B2bPartnerRequisites.tsx:85-86` (`if (!res.ok) return` bez kļūdas iemesla); `156-158` (labāk - lasa `data.error`)
- **Risks:** zems. Klusā kļūda vs mapēts `error` kodu.
- **Ieteikums:** Vienot rekvizītu saglabāšanas ceļus ar API-003 stila kodu lasīšanu.
- **Drošība:** droši.

### API-032

- **Vieta:** `app/api/partner/orders/bulk/route.ts:219` (`orderId` atbildē), citur admin/B2B tipiski `sessionId` (Stripe)
- **Risks:** zems. Nosaukumu dualitāte vienā produktā.
- **Ieteikums:** Dokumentēt: partnera `orderId` === Stripe session id; nesaukt par `session_id` JSON bez migrācijas.
- **Drošība:** lēmums (breaking rename).

### API-033

- **Vieta:** `app/api/partner/orders/bulk/route.ts:156` (`createdAt: ISO string`), partner arhīvs no Stripe `created` (unix)
- **Risks:** zems. Datumu formātu jaukums vienā domēnā.
- **Ieteikums:** Vienmēr ISO 8601 UTC virknē API; iekšēji `Date`.
- **Drošība:** droši.

### API-034

- **Vieta:** `lib/admin-bg-jobs-client.ts:89-91` (`message` + `detail` concatenation); servera `app/api/admin/bg-jobs` (jāvieno ar admin AI parseri)
- **Risks:** zems. Partial standardization jau ir; nav vienota ar `admin-ai-client-errors`.
- **Ieteikums:** Kopīgs `lib/api-client-errors.ts` admin darbiem un AI.
- **Drošība:** lēmums.

### API-035

- **Vieta:** `app/api/provin-select-consultation/route.ts:27` (`retryAfterSec` pie `rate_limited`); daļa route tikai `Retry-After` header
- **Risks:** zems. Klientam grūti rādīt atpakaļskaiti bez header/media body.
- **Ieteikums:** Vai body `retryAfterSec` visur, vai dokumentēt header-only.
- **Drošība:** droši.

### API-036

- **Vieta:** `app/api/operator-order/route.ts:42-112` (mašīnkodi + viena LV `error` ziņa `42`); `lib/staff-auth.ts:137-138` (`unauthorized` / `forbidden`)
- **Risks:** zems. Ārējais operators API jauc LV un angļu kodus; auth helperi konsekventi.
- **Ieteikums:** Operator API dokumentācijā fiksēt kodu sarakstu; 401/403 atbilst `staff-auth` pattern.
- **Drošība:** droši.

---

## Statistika (orientējoši)

- Pārskatīti ~432 `app/api/**/route.ts` faili.
- Kopā **36** punkti; pēc 2. sola **11 laboti**, **25 atvērti** (`it.todo`).

## Nākamais solis (ārpus šī PR)

1. Pieņemt mērķa shēmu (sadaļa augšā) lēmumu punktiem (API-002, 003, 006, …).
2. API-031 un pārējie drošie, kas nav konfliktā ar 402/webhook politiku.
3. Paplašināt Vitest ar maršrutu līmeņa paraugiem pēc shēmas apstiprināšanas.