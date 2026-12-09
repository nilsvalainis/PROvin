# Servera veiktspējas audits (2026-12)

Datums: 2026-12-04. Apjoms: `app/api/**`, servera `page.tsx`, `lib/**`, ko izmanto no API. Produkcija, maksas avoti, CSDD, Stripe un AI netika palaisti. PDF kods nemainīts.

Leģenda: **Labots šajā PR** = drošs mazi labojumi (līdz 10 vietām). **Tikai atskaite** = lielāks darbs vai biznesa/Stripe/CSDD/AI risks.

## Kopsavilkums

- Tipiskās pazīmes: pilni `listPaidCheckoutSessions` / `listManualOrders` + `readOrderDraftSummaries` visiem ID; admin dashboard un badges atkārto to pašu slodzi; dažviet secīgi `await`, ko var paralelizēt.
- Šajā PR: 9 droši labojumi (paralēlie `await`, Telegram `AbortSignal.timeout`, eCarsTrade N+1 lasījumi paralelizēti).
- Lielākais ilgtermiņa ieguvums: denormalizēti indeksi (VIN → orderId, partnera VIN dedupe), lai nemeklētu visā pasūtījumu vēsturē.

## Tabula

| Fails | Problēma | Aptuvena ietekme | Ieteikums | Risks (labot) |
| --- | --- | --- | --- | --- |
| `lib/vin-history.ts` | Katram VIN: visi paid + draft summaries visiem + līdz 8× pilns `readOrderDraft` | Augsta admin VIN meklēšanā | VIN/order indekss; summary pietiek avotu blokiem | Vidējs (datu forma) |
| `app/admin/(dashboard)/dashboard/page.tsx` | `listAdminOrders` + summaries/flags visiem filtrētajiem + N partner Blob + ingest/archive | Augsta katrā dashboard atvērumā | Kopīgs loader ar badges; atlikt sekundāro; **Labots šajā PR:** ingest un archive paralēli | Zems (labojums) |
| `lib/admin-badge-counts.ts` | Polling ~30 s: tas pats order load kā dashboard; IRISS žetoni secīgi | Vidēja–augsta aktīvā adminā | Vieglāks skaitītājs; **Labots šajā PR:** IRISS match + logistics `Promise.all` | Zems |
| `lib/b2b-partner-vin-dedup.ts` | `listManualOrders` + summaries **visiem** manual, pat 1 VIN pārbaudei | Augsta bulk-check | Partnera VIN indekss Blob/KV | Vidējs |
| `lib/listing-peek-conversion-load.ts`, `app/admin/(dashboard)/atras-vertesanas/page.tsx` | Atkārtoti paid + 500 peek + summaries visiem paid; 80× `readQuickEval` | Augsta šai lapai | Kopīgs kešs ar dashboard; statika retāk | Vidējs |
| `lib/checkthisreg-ingest.ts`, `lib/carfax-inbox.ts` | `listAdminOrders` + līdz 150× draft (+ marks) | Augsta cron/ingest | VIN → orderId karte | Vidējs |
| `app/api/admin/pro-today/route.ts` | Dashboard līdzīgs order + ingest ceļš | Vidēja | Kopīga `loadAdminDashboardSlice` ar kešu | Zems–vidējs |
| `app/api/ecsdd/pdf-inbox/route.ts` | 200× `readOrderDraft` pēc pilna order saraksta | Vidēja (CSDD inbox) | Indekss pēc VIN/plate; **tikai atskaite** (CSDD plūsma) | Augsts |
| `lib/quick-eval-service.ts` | `cleanupExpiredQuickEvals`: secīgi peek lasījumi | Vidēja cron | Ierobežots `Promise.all` batch | Zems |
| `app/api/partner/orders/bulk/route.ts` | Secīgi `createPartnerCreditVinOrder` | Vidēja lielam bulk | Paralēlisms tikai pēc kredītu/queue pārbaudes | Augsts |
| `app/api/admin/iriss-pasutijumi/ecarstrade-links/route.ts` | N+1: `readIrissPasutijums` katram saraksta ID | Vidēja | **Labots šajā PR:** `Promise.all` lasījumi | Zems |
| `app/api/admin/iriss-pasutijumi/google-contacts-backfill/route.ts` | Secīgi pasūtījums + Google kontakti | Vidēja | Pool ar concurrency griestiem | Vidējs |
| `lib/dealer-check-store.ts` | `hydrateMissingEntries` secīgi lasīja trūkstošos | Vidēja reti | **Labots šajā PR:** paralelizēti lasījumi, viens index write | Zems |
| `app/api/listing-peek/route.ts` | Secīgi rate limiti un push+e-pasts pirms atbildes | Zema–vidēja latence klientam | **Labots šajā PR:** paralēli limiti; `Promise.allSettled` notify | Zems |
| `app/api/vin-dekoders/route.ts` | Divi `checkRateLimit` secīgi | Zema | **Labots šajā PR:** `Promise.all` | Zems |
| `lib/notify.ts`, `lib/dealer-data-alert.ts`, `lib/b2b-order-notify.ts` | Telegram `fetch` bez timeout | Zema (karā request slotu) | **Labots šajā PR:** `postTelegramBotMessage` + `AbortSignal.timeout` | Zems |
| `lib/asv-oneauto-api.ts` | Ārējais JPEG `fetch` bez timeout | Zema admin avotā | `AbortSignal.timeout` kā citur `lib/` | Zems |
| `lib/b2b-partner-dashboard.ts` | `loadSpentCreditsForPartners`: visi manual + summaries | Vidēja partneru statistikā | Filtrēt pēc partnera pirms summaries | Vidējs |
| `lib/admin-orders-ingest-load.ts` | Jau batch dīlera darbi / `Promise.all` marks | - | Paraugs citiem ceļiem | - |
| `app/api/cron/dealer-data-sweep/route.ts` | Secīgi `runDealerDataJob` | Vidēja (cron budžets) | **Tikai atskaite** (apzināta secība, CSDD/dealer) | Augsts |
| Stripe / AI / CSDD maršruti | Potenciāli smagi, bet ārpus šī audita labojumiem | Mainīga | Atsevišķs audits ar mock; nemainīt bez Nila | Augsts |

## Šajā PR labotie faili

1. `lib/admin-badge-counts.ts`
2. `app/api/vin-dekoders/route.ts`
3. `app/admin/(dashboard)/dashboard/page.tsx`
4. `app/api/listing-peek/route.ts`
5. `lib/notify.ts`, `lib/dealer-data-alert.ts`, `lib/b2b-order-notify.ts`
6. `lib/dealer-check-store.ts`
7. `app/api/admin/iriss-pasutijumi/ecarstrade-links/route.ts`

## Pārbaudes

- `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`
- `npx vitest run` attiecīgajiem `*.test.ts`
- `eslint` mainītajiem failiem

## Saistība

- Klienta bundle audits: `docs/perf-audit.md` (2026-10, admin UI).
- Šis dokuments: servera I/O un API latence.