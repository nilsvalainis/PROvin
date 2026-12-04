# E-pasta piegāde (SMTP)

## Pazīmes

- Klients negūst apmaksas apstiprinājumu, atskaiti vai dīlera PDF; admin nesaņem jauna pasūtījuma paziņojumu.
- Vercel logs: `[stripe webhook] Customer payment confirmation email failed`, `[notify] Nav ADMIN_NOTIFY_EMAIL`, `[iriss-offer-notify] email`.
- UI: "Serverī nav SMTP." (`lib/dealer-check-delivery.ts:83-84`), dīlera sūtīšanas dialogs atsakās.
- Workspace / Gmail: "connection closed", ja nav pareizs `SMTP_PORT` / app password.

## Pirmās 5 min

1. Vercel Production env: `SMTP_USER`, `SMTP_PASS`, opcijas `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `ADMIN_NOTIFY_EMAIL` (`.env.example`, `lib/email/send-transactional.ts:53-80`).
2. Stripe webhook jau izpildījās? E-pasta kļūda **neatceļ** apmaksu - vispirms fulfillment (`docs/runbooks/stripe-webhook-fail.md`).
3. **Nesūtīt** automātiski visiem klientiem atkārtoti bez Nila teksta.

## Diagnoze

| Plūsma | Kods / API |
| --- | --- |
| SMTP konfigurācija | `lib/email/send-transactional.ts:53-58` (`isSmtpConfigured`) |
| Jauns pasūtījums adminam | `lib/notify.ts:75-83`, webhook `app/api/webhooks/stripe/route.ts` |
| Atskaite klientam | `app/api/admin/notify-report-ready/route.ts`, `lib/notify-report-ready-handler.ts` |
| Dīlera "Sūtīt klientam" | `lib/dealer-check-platform.ts`, `components/admin/useDealerDataJobControls.ts` |
| Dīlera "Datu nav" atkārtots | `app/api/admin/dealer-data/notify-email/route.ts` (tests `route.test.ts`) |
| Šablona tests | `app/api/admin/message-templates/[id]/test/route.ts` |
| Pielikumu limits | `lib/notify-report-email-limits.ts`, `lib/dealer-send-extra-files.ts` (18 MB kopā) |
| B2B no `SMTP_FROM_B2B` | `lib/b2b-topup-invoice.test.ts` (env piemēri ar `@example.lv`) |

**Admin maršruti:** pasūtījuma **Sūtīt atskaiti** / **Sūtīt klientam**, `/admin/teksti` (šabloni).

## Labošana

1. Labot env + **Redeploy** (`DEPLOY.md:33`).
2. **Viena** atkārtota sūtīšana caur esošo admin dialogu (apstiprinājums UI), ne jauns ad-hoc API.
3. Stripe apmaksas apstiprinājumam: ja solis `customer-email` neizpildījās, Stripe webhook **resend** (`lib/stripe-webhook-step.ts:16-18`) - sk. stripe runbook.
4. Rīta kopsavilkums: `MORNING_SUMMARY_TO` (`lib/admin-morning-summary-email.ts:26-27`) - tikai iekšējais.

## Ko nedrīkst

- Masveida cron, kas sūta klientiem bez žurnāla un bez Nila.
- `dealer-data/notify-email` izmantot kā "pateicos par pirkumu", ja jau bija atmaksa (`app/api/admin/dealer-data/notify-email/route.test.ts` konteksts).
- Publicēt `SMTP_PASS` vai īstus klientu e-pastus runbookos / logu izdrukās PR.

## Atvērtie jautājumi

- Vai ir centralizēts e-pasta delivery log (Message-ID) admin UI? **NEZINĀMS** - galvenokārt Vercel runtime logs + Gmail sent folder.
- Vai Telegram aizstāj e-pastu adminam? Daļēji (`lib/notify.ts:41-64`), bet nav pilna atskaite.