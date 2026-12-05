# AUDITS 1. solis: kļūdu uzraudzība un brīdinājumi adminam

Datums: 2026-12-04. Inventarizācija + P1/P2 labojumi (health, rēķins, kopīgs žurnāls). Mērķis: kritiskās plūsmas un admin kanāli.

Leģenda: **P1** - nauda vai klients bez skaidra stāvokļa; **P2** - darbs apstājas vai admin uzzina vēlu; **P3** - lokāla vai atkārtojama kļūda ar esošu ceļu.

## Kopsavilkums

| Kanāls | Kas darbojas |
| --- | --- |
| `GET /api/health` | `{ ok, commitSha, laiks }`, `Cache-Control: no-store`, rate limit |
| Admin piezīme (čips) | `Rēķina saglabāšana neizdevās` pēc `persistPaidOrderInvoice` kļūdas |
| Operācijas žurnāls | `lib/admin-operational-alerts-store.ts` (Blob + atmiņa) -> rīta e-pasts |
| Admin push / e-pasts / Telegram | Kā iepriekš (jauns pasūtījums, SLA, dīlera dati, B2B, u.c.) |
| Vercel runtime logs | Strukturēti prefiksi, bez personas datiem operāciju žurnālā |

**Zināmais parāds:** `ALERTING_KNOWN_DEBT_COUNT` (`lib/alerting-audit.test.ts`): Sentry/APM lēmums, izmaksu tūlītējs push, Stripe admin kanālu kļūma pasūtījuma skatā, klienta stāvoklis pēc apmaksas.

Testi: `lib/alerting-audit.test.ts`, `lib/admin-operational-alerts.test.ts`, `lib/health-*.test.ts`, `lib/invoice-persist-error.test.ts`.

---

## Plūsmu tabula (atjaunināta)

| Plūsma | fails:rinda | Kā admins uzzina | Risks | Statuss / ieteikums |
| --- | --- | --- | --- | --- |
| **Health / ping** | `app/api/health/route.ts` | Monitorings: GET 200, bez ārējiem zvaniem | P1 | **Ieviests** (bez Blob/Stripe ping - tikai process) |
| **Stripe webhook / rēķins** | `lib/invoice-storage.ts`, `lib/invoice-persist-failure.ts`, `app/api/webhooks/stripe/route.ts` | Admin čips + operāciju žurnāls + logs; webhook joprojām met 500, Stripe atkārto | P1 | **Ieviests** admin atzīme; klienta e-pasts netiek sūtīts, ja persist apstājas |
| **B2B kredīta notify** | `lib/b2b-order-notify.ts`, `lib/b2b-partner-place-vin-order.ts` | Operāciju žurnāls + logs | P1/P2 | **Ieviests** žurnāls |
| **notify-report-ready Dropbox** | `lib/notify-report-ready-handler.ts` | `dropboxError` API + operāciju žurnāls | P2 | **Ieviests** žurnāls |
| **Cron HTTP 500** | `lib/cron-route-failure.ts`, `app/api/cron/*/route.ts` | Operāciju žurnāls rīta e-pastā + logs | P2 | **Ieviests** visiem standarta catch |
| **Rīta kopsavilkums** | `lib/admin-morning-summary-load.ts`, `lib/admin-morning-summary-email.ts` | E-pasts: SLA, avoti, izmaksas, **Operācijas kļūdas (24 h)** | P2 | **Papildināts** |
| **Izmaksu 80% / 100%** | `lib/admin-costs.ts` | Rīta e-pasts + `/admin/izmaksas` | P2 | Tūlītējs push - **atlikts** (lēmums) |
| **Ārējs APM (Sentry)** | - | Nav | P2 | **atlikts** (lēmums Claude/Nils) |
| **Stripe admin Telegram/e-pasts** | `app/api/webhooks/stripe/route.ts:172-183` | Tikai logs | P2 | Admin pasūtījuma skatā - **atlikts** |
| **Klienta stāvoklis pēc apmaksas** | - | Daļēji Stripe Checkout | P2 | Publiska processing lapa - **atlikts** |

---

## Operāciju žurnāls

- Tīrā loģika: `lib/admin-operational-alerts.ts` (sanitizācija, rīta rindas).
- Glabāšana: `operational_alerts/recent.json` (tās pašas Blob/FS kā melnraksti), atmiņas fallback.
- Griesti: 120 ieraksti, 48 h maks. vecums, rītam 24 h logs, 8 rindas e-pastā.
- Kind: `invoice_persist`, `b2b_notify`, `report_dropbox`, `cron_http`.

---

## Health

`GET /api/health` atgriež `commitSha` no `VERCEL_GIT_COMMIT_SHA` vai `unknown`, `laiks` ISO. Nav env vērtību vai noslēpumu. Rate limit: `checkRateLimit` (`health:{ip}`, 60/min).

---

## Saistītie faili

- Žurnāls: `lib/admin-operational-alerts-store.ts`, `lib/cron-route-failure.ts`
- Rēķins: `lib/invoice-persist-error.ts`, `lib/order-admin-note-set.ts`
- Rīta: `lib/admin-morning-summary-load.ts`
- Testi: `lib/alerting-audit.test.ts`