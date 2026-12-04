# CORS un e-pasta galviņu drošības audits (2026-12-04)

Tikai testi un dokumentācija. Produkcijas kods šajā PR nav labots.

## Kopsavilkums

| Joma | Tests | Zināmais parāds (CI konstantes) |
|------|--------|----------------------------------|
| CORS / OPTIONS / ACAO | `lib/security-audit/cors-audit.test.ts` | `CORS_KNOWN_DEBT_COUNT` (=2) |
| E-pasta galviņu injekcija | `lib/security-audit/email-header-injection.test.ts` | `EMAIL_HEADER_KNOWN_DEBT_COUNT` (=2) |

Reģistrs: `lib/security-audit/known-debt.ts`. Ja tiek pievienots vai noņemts parāds, jāmaina konstante un šī tabula.

## CORS skartie punkti

| ID | Ceļš | Kas dara | Cross-origin ACAO |
|----|------|----------|-------------------|
| middleware-api-gate | `middleware.ts` | `/api/admin/*` vārti, partneru CSRF | Nē |
| lib-admin-api-gate | `lib/admin-api-gate.ts` | Origin allowlist, Sec-Fetch-Site | Nē |
| next-config-security-headers | `next.config.ts` | CSP, HSTS, X-Frame-Options | Nē |
| vercel-json | `vercel.json` | Deploy / crons | Nē |
| api-checkout-route | `app/api/checkout/route.ts` | Checkout POST bez ACAO | Nē |
| api-listing-peek-route | `app/api/listing-peek/route.ts` | Ātrais vērtējums bez ACAO | Nē |

Papildu inventārs kodā: `lib/security-audit/cors-inventory.ts`.

### CORS secinājumi

- Nav `Access-Control-Allow-Origin: *` un nav `Access-Control-Allow-Credentials` atbildēs.
- Admin un partneru mutating API ar `Origin: https://evil.example` tiek noraidīti (sesija / `forbidden_origin`).
- Nav atklāta Origin atspoguļošana bez allowlist (nav ACAO galviņu vispār).

### CORS zināmais parāds (P2)

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| cors-admin-webhook-cron-origin-skip | P2 | Rezerves `/api/admin/webhooks/*` un `/api/admin/cron/*` apiet Origin pārbaudi. |
| cors-admin-options-no-origin-gate | P2 | `OPTIONS` nav unsafe metode, middleware neprasa Origin (bez ACAO atbildes). |

## E-pasta sūtīšana (SMTP / nodemailer)

Centralizēti caur `lib/email/send-transactional.ts` (`sendSmtpMail`). Inventārs: `lib/security-audit/email-send-inventory.ts`.

| ID | Funkcija | Lietotāja ievade galviņās | Validācija |
|----|----------|---------------------------|------------|
| send-smtp-mail-core | `sendSmtpMail` | to, subject, replyTo | tikai `trim()` |
| report-ready-custom | `sendReportReadyEmail` | subject, text | to: `isValidOrderEmail` |
| dealer-operator | `sendDealerDataOperatorEmail` | subject, text | to: adresāta guards |
| partner-reply-to | `sendAdminNewPartnerNotificationEmail` | replyTo | partnera reģistrācija |
| listing-peek-lead-reply | `sendListingPeekLeadEmail` | replyTo | forma + e-pasta validācija |
| provn-select-reply | `sendProvinSelectConsultationLeadEmail` | replyTo | API validācija |
| payment-confirmation | `sendPaymentConfirmationEmail` | to | checkout / Stripe |
| template-test-email | `sendTemplateTestEmail` | to, subject | admin |
| csdd-sms-trigger | `sendCsddSmsTriggerEmail` | text | fiksēts subject |

### E-pasta testu paraugi (mock)

- `a@example.com\r\nBcc: injected@evil.example` (To / replyTo)
- `Temats\r\nX-Injected: 1` (Subject)

`isValidOrderEmail` noraida CRLF un komatus To laukos checkout ceļos.

### E-pasta zināmais parāds

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| email-smtp-subject-crlf | P1 | Subject ar `\r`/`\n` no operatora tiek nodots nodemailer bez normalizācijas. |
| email-smtp-to-replyto-crlf | P1 | `to` / `replyTo` tikai `trim()`; nodemailer sadala `\r\nBcc:` kā papildu adresātus, ja validācija apieta. |

## Palaišana

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/security-audit/*.ts docs/cors-epasts-audits.md
npx vitest run lib/security-audit/cors-audit.test.ts lib/security-audit/email-header-injection.test.ts
```