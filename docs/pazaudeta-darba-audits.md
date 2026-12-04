# Serverless „pazaudēta darba” audits (PROVIN / Vercel)

Datums: 2026-12-04 (atjaunināts pēc P1 labojumiem PR #1691). Mērķis: identificēt un samazināt darbu, kas pēc HTTP atbildes var tikt pārtraukts.

Kanons skaitlim: `lib/lost-work-known-debt.ts` (`LOST_WORK_KNOWN_DEBT_COUNT` = 4 pēc labojumiem).

## Labots (PR #1691, otrais solis)

- Stripe webhook: Meta Purchase un consultation seed -> `after()` ar try/catch.
- Paid index upsert: `upsertPaidCheckoutSessionFromStripeWithRetry` (1× retry, 250 ms); fulfillment turpinās (atvērts jautājums - `it.todo` testos).
- Copilot sarunas persist -> `after()`.
- `ensurePaidIndexHasSession` -> `runInServerlessAfter`.
- ecsdd pdf-inbox push -> `after()` + await.
- Checkout InitiateCheckout (5 maršruti) -> `runInServerlessAfter`.
- Dīlera send-pdf Dropbox -> `after()` ar catch; VIN scan monitor -> `runInServerlessAfter`.

## 1. Floating promises (route handleri un server kods)

### Kas jau ir apzināti labi

- Lielākā daļa ilgstoša darba pēc atbildes iet caur `after()` no `next/server` (Stripe webhook, operator pasūtījums, admin bg-jobs, cron maršruti, VIN foto Dropbox, partneru sekojošie soļi u.c.).
- `lib/b2b-partner-place-vin-order.ts` - `schedulePartnerCreditVinOrderFollowups` ievieto paziņojumus un ielasi `after()` blokā.
- `lib/vin-scan/monitor-store.ts` - mēģina `after()` pirms metrikas rakstīšanas.

### Zināmais parāds (sk. arī testu `lib/lost-work-floating-promises.test.ts`)

| Prioritāte | Vieta | Kas var pazust | Ieteikums |
|------------|--------|----------------|-----------|
| P1 | `app/api/webhooks/stripe/route.ts` - `fulfillPaidCheckoutSession` | Meta Purchase CAPI (`void notifyMetaPurchaseFromStripeSession`) | `after()` vai `await` pirms sesijas dedupe pabeigšanas |
| P1 | `app/api/webhooks/stripe/route.ts` - `startPaidOrderDownstream` | PROVIN Select melnraksta sēkla (`void ensureConsultationDraftSeed`) | `after(async () => ...)` |
| P1 | `app/api/admin/copilot/route.ts` - POST/PUT | Copilot sarunas persist (`void appendCopilotChatMessages`) | `await` vai `after()` |
| P1 | `lib/admin-orders.ts` - `getCheckoutSessionDetailFromStripe` | Apmaksāto indeksu (`void ensurePaidIndexHasSession`) | `await` / `after()` |
| P1 | `app/api/ecsdd/pdf-inbox/route.ts` - POST | Admin push, ja PDF neatrod pasūtījumu (`Promise.then` + `sendAdminPush`) | `await sendAdminPush` vai `after()` |
| P2 | `app/api/checkout/*.ts` (legacy, test-pricing, upsell, business-link, client-link) | Meta InitiateCheckout (`void notifyMetaInitiateCheckout`) | `after()` vai apzināts „best effort” |
| P2 | `lib/ltab-auto.ts`, `lib/ecsdd-auto.ts`, `lib/traficom-fi-auto.ts` | `void recordSourceOutcomes(...)` - avotu veselības metrikas | `after()` fakultatīvi |
| P2 | `app/api/admin/dealer-data/send-pdf/route.ts` u.c. | E-pasts `await`, Dropbox `after(saveOrderDocumentToDropboxSafe)` | Pārbaudīt after kļūdas; manuāls sync |

Klusi norītas kļūdas (tikai žurnāls, fulfillment turpinās): Stripe webhook - `upsertPaidCheckoutSessionFromStripe`, business/client link `consume*` (sk. §2).

## 2. Daudzsoļu rakstīšana bez pilnas atomitātes

### Stripe apmaksa -> pasūtījums -> e-pasts -> ielase

Plūsma: `app/api/webhooks/stripe/route.ts` + `lib/stripe-webhook-step.ts`.

- **Idempotence:** `tryBeginStripeEvent` / `runStripeFulfillmentStepOnce` (`notify`, `downstream`, `customer-email`) - Stripe atkārtojums neizmanto pabeigtos soļus; kļūdaina sola atbrīvo atslēgu atkārtošanai.
- **Daļējs stāvoklis:** ja `upsertPaidCheckoutSessionFromStripe` neizdodas, fulfillment turpinās (tikai `console.warn`) - admin saraksts var kavēties, kamēr Stripe atkārto webhook.
- **Klienta e-pasts:** pēdējais solis; SMTP kļūme met error - Stripe atkārto tikai e-pasta soli (pēc dizaina).
- **Rēķina PDF:** `persistPaidOrderInvoice` kļūme aptur fulfillment (throws).
- **B2B wallet top-up:** kredīts sinhroni, e-pasts un rēķina piesaiste secīgi; kompensācija caur Stripe atkārtojumu / manuālu pārbaudi.
- **Vecās B2B pakas (`b2b_pack`):** kredītu piešķiršana `after()` - ja fona darbs neizpildās, palīdz Stripe webhook atkārtojums (dedupe atslēgas).

### B2B maks -> pasūtījums (`purchaseB2bWalletProduct`)

`lib/b2b-wallet-purchase.ts`:

1. Atomārs noraksts makā (`updateB2bWallet` + `applyB2bWalletPurchase`, idempotence ar `idempotency-key`).
2. Pasūtījuma izveide.
3. Ja rinda neizdodas - **automātiska atmaksa** makā (`queue_failed`).
4. Sekošana: `schedulePartnerCreditVinOrderFollowups` - Telegram/e-pasts/push un ielase `after()` (ja after krīt, pasūtījums tomēr ir izveidots).

### Pavadzīme -> statuss -> Dropbox

- Izdošana: API atjaunina statusu; `ensureWaybillRequestInDropbox` bieži `after()` (Aivars / admin ceļi).
- **Kompensācija:** `sweepWaybillRequestsToDropbox` cronā (`app/api/cron/iriss-waybill-reminders/route.ts`) - 7 dienas bez `dropboxPath`.
- Dropbox augšupielāde idempotenta (`lib/iriss-waybill-dropbox-core.ts` - meklē esošu failu, nepārraksta).

### Operatora / manuālie pasūtījumi

- `app/api/operator-order/route.ts`, `app/api/admin/manual-orders/route.ts` - Dropbox un plate/VIN/soļi `after()`; atbilde klientam nonāk ātrāk par fona darbu.

### Audita / dīlera sūtīšana

- Galvenā loģika `lib/notify-report-ready-handler.ts` - e-pasts un `recordAuditSendOnServer` ar `await`.
- Admin maršrutos (`order-client-marks`) e-pasti ar `await`; žurnāla atjaunināšana pēc sūtīšanas.

## 3. `unhandledRejection`, `setTimeout`, `setInterval`

### Process līmenis

- Repozitorijā **nav** `instrumentation.ts` un **nav** `process.on("unhandledRejection")` apstrādes servera kodā (P2 parāds).
- Apzināti `void ...catch(...)` vietās (piem. `lib/invoice-counter.ts` - `triggerInvoiceSequenceRepairInBackground`) - darbs vēl notiek pirms handlera atgriešanās, bet bez `after()` garantijas pēc atbildes.

### `setTimeout` / `setInterval` servera kodā

Lielākoties pieņemami:

- **Abort timeouts** pie `fetch` (piem. `lib/csdd-tech-data.ts`, `lib/rate-limit.ts`, `lib/listing-scrape-server.ts`) - `clearTimeout` pēc atbildes.
- **Retry sleep** ar `await new Promise(setTimeout)` cron / auto plūsmās - saistīts ar aktīvu request.
- **`lib/admin-orders-backup.ts`** - `Promise.race` ar `setTimeout` Stripe saraksta budžetam (tā paša pieprasījuma ietvaros).

Nav serverless route handleros ilgstošu `setInterval` (periodika ir Vercel cron vai klienta `window.setInterval` komponentēs).

## 4. Testi un uzturēšana

- `lib/lost-work-known-debt.ts` - vienotais parādu saraksts un `LOST_WORK_KNOWN_DEBT_COUNT`.
- `lib/lost-work-floating-promises.test.ts` - skaita konsekvence, anchor fragmenti, heuristika zināmos route failos.
- Labojot parādu: izņem ierakstu no masīva, samazini skaitītāju, atjaunini šo dokumentu.

## 5. Nākamie soļi (ārpus šī PR)

1. P1: `after()` / `await` Stripe Meta un consultation seed, Copilot persist, paid index, ecsdd push.
2. P1: Stripe paid index upsert - vai nu failēt fulfillment, vai garantēts retry.
3. P2: `instrumentation.ts` ar `unhandledRejection` žurnalēšanu (bez PII).
4. P2: Meta InitiateCheckout checkout maršrutos - vienots `after()` šablons.