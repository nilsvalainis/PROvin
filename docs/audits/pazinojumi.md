# Paziņojumu sistēmas audits (1. solis)

Datums: 2026-12-04. Apjoms: tikai izpēte, `docs/audits/pazinojumi.md` un `lib/notify-system-audit.test.ts`. Produkta koda izmaiņas nav.

## Kopsavilkums

PROVIN admin un klientu paziņojumi ir sadalīti pa kanāliem: SMTP (`lib/email/send-transactional.ts`), Telegram (`lib/notify.ts`), web push (`lib/admin-push.ts`), cron e-pasti (`app/api/cron/*`). Stripe apmaksa un atkārtoti webhook tiek ierobežoti ar `lib/stripe-webhook-dedupe-store.ts` un soli pa solim `lib/stripe-webhook-step.ts`. «Sūtīt atskaiti» žurnālo `lib/client-report-sends.ts` un adresāta aizsardzību `lib/report-recipient-guard.ts`.

Galvenais zīmola risks: B2B maka papildināšanas **Stripe checkout rindas nosaukums** joprojām ir «IRISS», kamēr partnera e-pasts un rēķins lieto «PROVIN». Citi riski: cron atkārtojums bez atslēgas (rīta kopsavilkums), admin «Sūtīt atskaiti» bez idempotences (dubultklikšķis), push abonementi pēc staff atsaukšanas.

Zināmo defektu skaits testos: konstante `NOTIFY_KNOWN_DEBT_COUNT` failā `lib/notify-system-audit.test.ts` (pēc 2. solīša labojumiem: 3).

**2. solis (šis PR turpinājums):** N-01 (PROVIN Stripe nosaukums), N-02 (atsevišķs top-up admin kanāls), N-03 (rīta cron dedupe), N-04 (report-ready servera idempotence + `forceResend`), N-06 (staff push revoke + filtrs sūtīšanā).

## Notikumu kartējums

| Notikums | Klienta e-pasts | Admin e-pasts | Telegram | Push |
| --- | --- | --- | --- | --- |
| Stripe pasūtījums apmaksāts | `sendPaymentConfirmationEmail` (`app/api/webhooks/stripe/route.ts` ~239) | `notifyAdminEmail` (~179) | `notifyAdminTelegram` (~174) | `adminPushNewOrderMessage` (~184) |
| B2B maka papildināšana | `sendB2bWalletTopupInvoiceEmail` + `renderB2bTopupInvoiceEmail` (~217-236) | `notifyAdminB2bWalletTopup` | tajā pašā funkcijā | `adminPushB2bWalletTopupMessage` |
| Atskaite gatava | `sendReportReadyEmail` (`lib/notify-report-ready-handler.ts`) | - | - | - |
| MINI → AUDITS ieteikums | operators / šablons (`lib/email/mini-to-audits-recommendation.ts`) | - | - | - |
| B2B VIN no konta | partnera plūsma | `notifyAdminB2bCreditOrders` (`lib/b2b-order-notify.ts`) | šajā modulī | `sendAdminPush` |
| B2B maka atmaksa | `trySendB2bWalletRefundEmail` | - | - | - |
| Google atsauksmes lūgums | `review-ask-cron` / `send-transactional` | - | - | - |
| Rīta kopsavilkums | `sendMorningSummaryEmail` (`app/api/cron/morning-summary/route.ts`) | - | - | `adminPushMorningMessage` |
| IRISS piedāvājums (klienta lēmums) | **Klientam nesūta** (`send-transactional` ~280) | staff/Nils | - | tikai admin (`iriss-offer-notify-shared.ts`) |
| Staff uzaicinājums | `sendStaffInviteEmail` (`lib/staff-invite-email.ts`) | - | - | - |

## Kas darbojas pareizi (pārbaudīts ar testiem vai esošiem `lib/*.test.ts`)

1. **Stripe webhook idempotence:** `tryBeginStripeEvent(event.id)` pirms apstrādes; `fulfill:${sessionId}`; soļi `fulfill-notify:`, `fulfill-customer-email:` (`lib/stripe-webhook-step.test.ts`).
2. **Atkārtots solis nesūta vēlreiz:** `runStripeFulfillmentStepOnce` atgriež `skipped` (`lib/stripe-webhook-step.ts` 20-34).
3. **Sūtīšanas žurnāls atskaitei:** `recordClientReportSend` versijas (`lib/client-report-sends.ts` 42-76).
4. **Nepareizs adresāts (B2B):** `evaluateReportRecipient` bloķē partnera e-pastu svešā pasūtījumā (`lib/report-recipient-guard.test.ts`).
5. **Bloķēto saraksts:** `REPORT_RECIPIENT_BLOCKLIST` (`lib/report-recipient-guard.ts` 8, 91-98).
6. **Telegram privātums:** tikai vārda iniciālis (`lib/notify-telegram-privacy.test.ts`).
7. **Push auditorija:** PRO notikumi tikai `userKey === "admin"` (`lib/admin-push.ts` 18-21, `lib/admin-push.test.ts`).
8. **Push 410/404:** mirušie endpointi tiek noņemti (`lib/admin-push.ts` 45-50).
9. **Cron dedupe (daļa):** `cron-notify-dedupe-store.ts` + `admin-unpaid-remind-cron.ts`, `iriss-waybill-reminders.ts`, `lib/termini/run.ts`.
10. **B2B atmaksas e-pasts:** `refund.emailSentAt` idempotence (`lib/dealer-data-job-types.ts` 116, `lib/b2b-wallet-refund-notify.test.ts`).
11. **Maka papildināšanas kredīts:** vienreiz par Stripe sesiju (`lib/b2b-wallet.test.ts`).
12. **Partnera e-pasta teksts pēc apmaksas:** `renderB2bTopupInvoiceEmail` paraksts «PROVIN» (`lib/b2b-topup-invoice.ts` 43-56).
13. **B2B From:** `getB2bMailFromAddress` aizstāj `IRISS` prefiks ar `PROVIN` (`lib/email/mail-config.ts` 21-23).
14. **Valoda:** `decideClientLangForOrder` webhook apstiprinājumam; `CLIENT_REPORT_LANGS` atskaitei (`notify-report-ready-handler.ts` 147-149).
15. **Atsauksmes rinda:** demo / internal / B2B izlaists (`notify-report-ready-handler.ts` 578-603).
16. **Rīta cron laiks:** tikai Rīgas 08:00 (`lib/admin-morning-summary-email.test.ts`).
17. **Garas svītras:** `messages/**` un `lib/email/*` copy auditē `lib/public-copy-dashes.test.ts`, `lib/email/mini-to-audits-recommendation.test.ts`.

## Atradumi

| ID | Prioritāte | Temats | Vieta | Apraksts | Ieteikums |
| --- | --- | --- | --- | --- | --- |
| N-01 | P1 | Zīmols B2B top-up | `lib/b2b-wallet-topup-label.ts` 2-6 | Stripe produkta nosaukums «IRISS konta papildināšana» (visās valodās). Partnera e-pasts un PDF jau PROVIN. | Pārsaukt uz PROVIN (bez .LV), saskaņot ar `B2B_CLIENT_BRAND`. |
| N-02 | P2 | Nepareizs admin signāls | `app/api/webhooks/stripe/route.ts` 172-185 | B2B maka papildināšana izsauc to pašu admin Telegram/e-pastu/push kā VIN pasūtījumu (būs tukšs VIN vai maldinošs teksts). | Izlaist `notify` soli, ja `isB2bWalletTopupFulfillment`, vai atsevišķs admin šablons. |
| N-03 | P2 | Cron dublikāts | `app/api/cron/morning-summary/route.ts` 26-78 | Nav `cron_notify` vai citas atslēgas: ja cron atkārtojas pēc veiksmīga SMTP, iespējams otrs e-pasts/push. | Pievienot dienas atslēgu `cron_notify/morning-summary.json` (kā `admin-unpaid-remind-cron.ts`). |
| N-04 | P2 | Dubultklikšķis | `lib/notify-report-ready-handler.ts` (viss POST) | Nav idempotences atslēgas: divi ātri pieprasījumi = divi e-pasti (žurnāls to atļauj kā versijas, bet klients saņem dubultu). | UI `busy` palīdz, bet serverī: `Idempotency-Key` vai īslaicīgs claim. |
| N-05 | P2 | Webhook dedupe | `lib/stripe-webhook-dedupe-store.ts` 35-53 | Bez `BLOB_READ_WRITE_TOKEN` dedupe tikai procesa atmiņā; jaunā instance var atkārtot admin/klienta e-pastu. | Dokumentēt obligātu Blob prodā; vai 500 `dedupe_unavailable`, ja nav persistent krātuves. |
| N-06 | P2 | Push pēc revoke | `lib/staff-store.ts` (revoke/delete), `lib/admin-push-store.ts` | Atsaucot staff vai dzēšot lietotāju, sesijas beidzas, bet `admin-push-subscriptions.json` ieraksti paliek līdz 410. | Noņemt abonementus ar `userKey === staff:…` revoke/delete laikā. |
| N-07 | P2 | Demo paraugi | `lib/admin-notify-client-eligibility.ts` 20-24 | `canNotifyClientOrder` neņem vērā `isDemo`: apmaksātam demo var nosūtīt klienta atskaiti (atsauksme jau izslēgta). | Produkta lēmums: bloķēt `isDemo` vai obligāts `REPORT_RECIPIENT_BLOCKLIST`. |
| N-08 | P3 | List-Unsubscribe | `lib/review-ask.ts`, `send-transactional` review | Atsauksmes lūgums nav transakcionāls, bet nav `List-Unsubscribe` galvenes. | Lēmums: vai uzskatīt par mārketingu un pievienot galvenes / opt-out saiti. |
| N-09 | P3 | Rēķina prefikss | `lib/b2b-topup-invoice.ts` 16-17 | E-pasta zīmols PROVIN, bet numurs `IRS-YYYY-XXXX`. | Lēmums grāmvedībai, ne obligāti paziņojumu kļūda. |

## Pazaudēti sūtījumi (kļūdu norīšana)

| Vieta | Uzvedība | Risks |
| --- | --- | --- |
| `lib/b2b-order-notify.ts` 56 | `Promise.allSettled`; kļūda tikai `console.error` | Daļēji nosūtīts (push OK, e-pasts nē) bez atkārtota mēģinājuma |
| `lib/admin-push.ts` 52-54 | `catch` atgriež `{ sent: 0 }` | Galvenā darbība turpinās (apzināti) |
| `notify-report-ready-handler.ts` 543-567 | žurnāls/snapshot kļūda `console.error`, atbilde 200 | E-pasts aizgājis, žurnāls var trūkt |
| Stripe klienta solis | `customer-email` solis met kļūdu → Stripe retry tikai šo soli | Pareizi (`stripe-webhook-step.ts`) |

## Testi

- Jauns fails: `lib/notify-system-audit.test.ts` (uzvedība + `it.todo` defektiem).
- Esošie būtiskie: `lib/stripe-webhook-step.test.ts`, `lib/report-recipient-guard.test.ts`, `lib/notify-report-ready-audit-send.test.ts`, `lib/b2b-wallet-refund-notify.test.ts`, `lib/admin-morning-summary-email.test.ts`, `lib/email/email-i18n-audit.test.ts`, `lib/email/mini-to-audits-recommendation.test.ts`.

## 2. solis (vēl nav)

- Labot P1/P2 produktā atsevišķos PR.
- Pēc labojumiem pārvērst attiecīgos `it.todo` par īstiem testiem un samazināt `NOTIFY_KNOWN_DEBT_COUNT`.