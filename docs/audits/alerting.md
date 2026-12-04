# AUDITS 1. solis: kļūdu uzraudzība un brīdinājumi adminam

Datums: 2026-12-04. Produkta kods nemainīts - tikai inventarizācija. Mērķis: kritiskās plūsmas, kā admins uzzina par kļūdām, un zināmais parāds.

Leģenda: **P1** - nauda vai klients bez skaidra stāvokļa; **P2** - darbs apstājas vai admin uzzina vēlu; **P3** - lokāla vai atkārtojama kļūda ar esošu ceļu.

## Kopsavilkums

| Kanāls | Kas darbojas |
| --- | --- |
| Admin push (VAPID) | Jauns pasūtījums, rīta kopsavilkums, auto-iļāde, CSDD login, B2B kredīti, dīlera brīdinājumi, IRISS piedāvājumi, neapmaksātie |
| Admin e-pasts | Jauns pasūtījums, rīta kopsavilkums (ar izmaksām 80/100), SLA brīdinājums, dīlera dati, B2B, IRISS |
| Telegram | Jauns pasūtījums, SLA, dīlera alerti (ja `TELEGRAM_*`) |
| Admin UI | Pasūtījuma auto-ingest čipi, izmaksu panelis, rīta kopsavilkums `/admin/kopsavilkums`, `stripeError` sarakstos |
| Vercel runtime logs | `[plūsma]` prefiksi `console.info/warn/error` - galvenais atkļūdošanas avots |
| Stripe | Webhook 500 → Stripe atkārto; daļa soļu ar dedupe (`runStripeFulfillmentStepOnce`) |

**Nav:** Sentry vai cits ārējs APM; **nav** publiska `health` / `ping` maršruta Next lietotnē. e.csdd relejam ir iekšējs `ping()` (`relay/provin-ecsdd`), tas nav PROVIN admin monitorings.

Testi par esošo uzvedību: `lib/alerting-audit.test.ts`. Parāda skaits: `ALERTING_KNOWN_DEBT_COUNT`.

---

## Plūsmu tabula

| Plūsma | fails:rinda (atsauce) | Kā admins uzzina | Risks | Ieteikums |
| --- | --- | --- | --- | --- |
| **Stripe webhook / apmaksas izpilde** | `app/api/webhooks/stripe/route.ts:617-689` | Jauns pasūtījums: push + (Telegram/e-pasts soļī `notify`, kļūdas tikai `console.error`). Kritiska kļūma: HTTP 500, Stripe atkārto. Invoice kļūda met ārā un aptur fulfillment. Daļa sekundāro kļūdu tikai logs (`warn`/`error`). | P1 | P1 soļiem (invoice, dedupe down) push; Telegram/e-pasta kļūmai statuss admin pasūtījumā vai rīta kopsavilkumā |
| **Stripe soļu idempotence** | `lib/stripe-webhook-step.ts:20-34` | Admins netieši: atkārtots webhook ne dubulto admin e-pastu; neveiksmīgs solis atbrīvots atkārtojumam | P3 | Saglabāt; dokumentēt Stripe Dashboard retry |
| **Pasūtījuma atskaite (PDF / sūtīšana)** | `lib/notify-report-ready-handler.ts:486-545` | Operators redz API `send_failed` admin dialogā; veiksmīgs sūtījums `recordClientReportSend`. Blob/Dropbox/snapshot kļūdas: atbilde var būt 200 ar `dropboxError`, tikai logs | P2 | Ja e-pasts nosūtīts, bet arhīvs nav, skaidrs brīdinājums UI; ne tikai `console` |
| **Klienta apstiprinājuma e-pasts (pēc apmaksas)** | `app/api/webhooks/stripe/route.ts:208-267` | Klients: nesaņem e-pastu; admins: logs. Solis atbrīvots, Stripe atkārto tikai `customer-email` | P2 | Admin rinda „klienta apstiprinājums neizdevās” pie pasūtījuma |
| **Rīta kopsavilkums** | `app/api/cron/morning-summary/route.ts:26-78`, `lib/admin-morning-summary-load.ts:44-92` | E-pasts + push 08:00 Rīgā; SLA rindas, `failingSources` (3× kļūda), `costAlerts` 80/100, VIN scan rindas. Cron kļūme: 500 + `console.error` | P2 | Cron neveiksmei atsevišķs push; UI rāda `stripeError` no Stripe saraksta |
| **Izmaksu limiti 80% / 100%** | `lib/admin-costs.ts:640-674`, `lib/admin-morning-summary-email.ts:116-121` | Admin `/admin/izmaksas` baneris; rīta e-pasts. Nav tūlītēja push, kad slieksnis šķērsots (izņ. `oneauto-daily-spend`, AutoDNA kredīti) | P2 | Push vai Telegram, kad `collectCostAlerts` pirmoreiz sasniedz 80/100 mēnesī |
| **Izmaksu snapshot cron** | `app/api/cron/izmaksas-snapshots/route.ts:18-35` | Tikai Vercel logs `[cron/izmaksas-snapshots] failed` | P2 | Neveiksme rīta kopsavilkumā vai push |
| **Vispārīgi cron darbi** | `app/api/cron/*/route.ts`, `vercel.json:134+` | Vairums: `console.error` + JSON `{ error }`. Daži paziņo push (unpaid, offer deadlines, waybill). Nav vienota „cron veselības” paneļa | P2 | Centralizēt cron rezultātu Blob + rīta rinda „cron failed: …” |
| **CSDD maksas auto (SMS)** | `lib/csdd-paid-auto.ts:91-104`, `app/api/cron/csdd-paid-auto/route.ts` | Push „vajag pieslēgties”; job stāvoklis Blob; admin čipi `auto-ingest` | P2 | Ja cron pilnībā nereaģē, push (šobrīd tikai logs) |
| **IRISS pavadzīmes** | `lib/iriss-waybill-requests-store.ts`, `app/api/cron/iriss-waybill-reminders/route.ts` | Push pieprasītājam / Aivaram; cron atgādinājumi | P2 | Dropbox sweep kļūda: logs, nav globāla alerta |
| **Maksas avoti (AutoDNA, CarVertical, LTAB, CARFAX)** | `lib/autodna-auto.ts:254-260`, `lib/carvertical-auto.ts`, `lib/ltab-auto.ts`, `lib/carfax-inbox.ts` | Admin push par zemu atlikumu / login / neveiksmi; avotu veselība `source-health` → rīta e-pasts (3× pēc kārtas) | P2 | Ja push `.catch(() => undefined)`, pārliecināties, ka veselības counters aug |
| **Blob rakstīšana (melnraksti, rēķini)** | `lib/admin-order-draft-store.ts` (ifMatch), `lib/invoice-storage.ts:53-67` | Konflikts: UI kļūda operatoram. Invoice blob: `catch` → `false`, webhook var mest `invoice persist` | P1 | Strukturēts log ar `sessionId`; ne norīt klusām |
| **B2B kredītu norakstīšana** | `app/api/partner/orders/route.ts:94+`, `lib/b2b-partner-place-vin-order.ts:142-154` | Obligāts `notifyAdminB2bCreditOrders` (push/TG/e-pasts); followup kļūdas tikai `console.error` | P1 | Ja norakstīts, bet notify neizdevās, rinda adminā |
| **IRISS piedāvājumi (termiņš)** | `lib/iriss-offer-expiry-run.ts:3-7`, `app/api/cron/iriss-offer-deadlines/route.ts` | Push Nilam; pasūtījumā nekas netiek rakstīts | P3 | Ja cron down >7 d., vairs neziņo (`MAX_LATE_MS`) - dokumentēts |
| **IRISS piedāvājumi (klienta lēmums)** | `lib/iriss-offer-notify.ts:3-6` | E-pasts + push; kļūdas logs, atbilde klientam netiek apturēta | P3 | Pietiekams |
| **Pasūtījuma auto-intake** | `lib/order-auto-intake.ts:233-261`, `app/api/cron/order-auto-intake/route.ts` | Push ar skaitļiem; foto/thecarapi kļūdas `console.warn`, neaptur | P3 | Kritiskai scan kļūdai čips pasūtījumā |
| **Dīlera datu ielāde** | `lib/dealer-data-alert.ts:1-79` | Push + e-pasts + Telegram; `console.warn` kad nosūtīts | P2 | Labi; saglabāt vienotu kanālu |
| **Health / ping** | (nav `app/api/**/health`) | Nav | P1 | `/api/health` ar Blob lasījumu, `CRON_SECRET` esamību, SMTP konfig (bez sūtīšanas) |
| **Ārējs monitors (Sentry u.c.)** | - | Nav integrācijas | P2 | Lēmums Nils/Claude (sk. `it.todo` testos) |

---

## Detalizācija pa jautājumiem

### 1) Klusa neveiksme - vai admins zina?

- **Zina labi:** jauns maksāts pasūtījums (push), B2B kredīta pasūtījums, dīlera alerti, CSDD login push, rīta kopsavilkums ar SLA un izmaksām, avotu 3× streak rīta e-pastā.
- **Tikai logs / Stripe:** webhook apstrādes kļūda, vairums cron 500, Telegram vai admin e-pasta kļūda Stripe `notify` solī, sekundārie seed/upsert brīdinājumi.
- **Operators redz UI:** `notify-report-ready` kļūda, auto-ingest čipi, `stripeError` neapmaksāto sarakstā.

### 2) Strukturēts žurnāls (Vercel)

Bieži lietots prefikss `[stripe webhook]`, `[cron/…]`, `[api/admin/notify-report-ready]`, `[dealer-data-alert]`. Daļai ir objekts `{ sessionId }`. Nav vienota JSON shēmas vai kļūdu koda reģistra visā kodā.

### 3) Klienta stāvoklis

Pēc apmaksas: Stripe lapā „paid”; e-pasts atkarīgs no SMTP soļa. Kamēr atskaite nav sūtīta, klients parasti gaida (nav publiska „processing” lapas visiem produktiem). B2B partneris redz pasūtījumu kontā pēc kredīta norakstīšanas.

### 4) Atkārtošana

Stripe webhook automātiski atkārto. `runStripeFulfillmentStepOnce` ļauj atkārtot tikai neizpildītos soļus. Cron: `order-listing-history-retry`, `dealer-data-sweep`, `csdd-paid-auto` periodiski. Atskaite: operators var atkārtoti sūtīt no admin.

### 5) Izmaksu 80% / 100%

Loģika `costAlertLevel` / `collectCostAlerts`. Rādīšana: admin izmaksas + rīta e-pasts. Teksts apgalvo, ka brīdinājumi iekļauti rīta kopsavilkumā (`costAlertBannerText`). Tūlītējs push, šķērsojot slieksni dienas laikā, nav (izņemot atsevišķus avotus).

### 6) Health / ping

Next lietotnē nav. Vercel deploy success un manuāla pārbaude. Releji (ecsdd, autodna) ir savs process health.

---

## Saistītie faili

- Push: `lib/admin-push.ts`, `lib/admin-push-shared.ts`
- Paziņojumi: `lib/notify.ts`
- Avotu veselība: `lib/source-health.ts`, `lib/source-health-store.ts`
- Cron auth: `lib/cron-bearer.ts`, `CRON_SECRET`
- Testi: `lib/alerting-audit.test.ts`