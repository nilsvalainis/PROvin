# Stripe webhook / fulfillment

## Pazīmes

- Stripe Dashboard: webhook `https://provin.lv/api/webhooks/stripe` ar kļūdu vai atkārtotiem mēģinājumiem (`DEPLOY.md`, `next.config.ts` redirect no `/api/webhook/stripe`).
- Vercel **Runtime logs**: `[stripe webhook]`, `STRIPE_WEBHOOK_SECRET nav iestatīts`, `Webhook paraksts`, `failed`, `skip fulfillment`.
- Admin `/admin/pasutijumi` vai `/admin/kopsavilkums`: pelēks teksts `Neizdevās ielādēt pasūtījumus no Stripe` (`lib/admin-orders.ts:349-350`).
- Klients samaksājis, bet trūkst: melnraksta Blob, dīlera darba, avotu sēklas, apmaksas apstiprinājuma e-pasta.

**Nav** Next.js maršruta `/api/health` produkcijas aplikai. Releju veselība: `relay/provin-ecsdd/README.md` (`/ecsdd/health` uz releja).

## Pirmās 5 min

1. Stripe → Developers → Webhooks → pēdējie notikumi (`checkout.session.completed`, `checkout.session.async_payment_succeeded`).
2. Vercel logs pēc `sessionId` (Checkout ID `cs_…`).
3. Admin atvērt konkrēto pasūtījumu `/admin/orders/<sessionId>`: vai Stripe summa un VIN sakrīt ar Dashboard.
4. **Nedarīt** atmaksu un **nesūtīt** klienta e-pastu, kamēr nav skaidrs, kas jau izpildījās.

## Diagnoze

| Kas | Kur |
| --- | --- |
| Webhook handlers | `app/api/webhooks/stripe/route.ts` |
| Soļu idempotence (admin e-pasts, downstream, klienta e-pasts) | `lib/stripe-webhook-step.ts:20-34` |
| Dedupe atslēgas | `lib/stripe-webhook-dedupe-store.ts` |
| Fona intake pēc apmaksas | `lib/order-auto-intake.ts`, cron `app/api/cron/order-auto-intake/route.ts` |
| Avotu sēkla | `lib/admin-paid-order-source-seed.ts` |
| Env | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (`.env.example`, `DEPLOY.md`) |
| Admin maršruti | `/admin/pasutijumi`, `/admin/kopsavilkums`, `/admin/orders/<sessionId>` |

Ja webhook daļēji izpildījās: nākamais Stripe **retry** atbrīvo neizdotos soli (`releaseStripeEvent`) un mēģina tikai trūkstošo (`lib/stripe-webhook-step.test.ts`).

## Labošana (droši atkārtot)

1. **Stripe Dashboard** → atlasīt notikumu → **Resend** (tas pats `event.id`). Drošāk par manuālu dubultu izpildi, jo soļi ir idempotenti.
2. **Dīlera dati (OneAuto u.c.)**: pasūtījuma darba vieta → **Ielasīt vēlreiz** (`components/admin/useDealerDataJobControls.ts:136-167`, `POST /api/admin/dealer-data`). Ar `force: true` tikai pēc apstiprinājuma (atkārtojums **neiekasē** atkal - `DEALER_DATA_RETRY_NO_RECHARGE_HINT`).
3. **Numurzīme → VIN / CSDD**: sarkanā josla → **Atkārtot** (`components/admin/AdminOrderVinPlateResolutionBanner.tsx`, `POST /api/admin/order-plate-vin-resolve`).
4. **Fona auto-intake** (tikai ar `CRON_SECRET`, ne no publiskas lapas): `POST /api/cron/order-auto-intake` ar `{"sessionId":"cs_…","vin":"…"}` (`app/api/cron/order-auto-intake/route.ts`). **NEZINĀMS - jāpārbauda Nils**, vai to drīkst lietot ārpus Vercel cron.

Ko **nedrīkst** izmantot kā "fulfillment pogu": `Atgriezt maksājumu` (`app/api/admin/dealer-data/refund/route.ts`) - tas ir atmaksa, ne ielāde.

## Ko nedrīkst

- Dubulta **Stripe atmaksa** vai otrs atmaksas e-pasts, ja `job.refund` jau eksistē (`lib/admin-dealer-data-refund.ts`).
- Klienta **maksājuma apstiprinājuma** vai **atskaites** e-pasts bez Nila "jā" (Webhook to sūta automātiski vienu reizi per soli).
- Manuāli veidot jaunu Checkout sesiju tam pašam klientam, lai "salabotu" webhook.
- Mainīt `STRIPE_WEBHOOK_SECRET` bez Stripe Dashboard signing secret un **Redeploy** (`DEPLOY.md`).

## Atvērtie jautājumi

- Vai ir atsevišķs admin UI "replay webhook" bez Stripe Dashboard? Repozitorijā **nav** - tikai Stripe resend + admin rīki augšā.
- Vai `GET` uz `/api/webhooks/stripe` jāuzskata par monitoringu? Atgriež 405 ar paskaidrojumu (`app/api/webhooks/stripe/route.ts:610-614`).