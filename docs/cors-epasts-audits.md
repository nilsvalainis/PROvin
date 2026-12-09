# CORS un e-pasta galviņu drošības audits (2026-12-04)

Dokumentācija un Vitest slānis. P1 labojumi ieviesti `lib/email/mail-header-sanitize.ts` un `sendSmtpMail`; CORS P2 labojumi `lib/admin-api-gate.ts`.

## Kopsavilkums

| Joma | Tests | Zināmais parāds (CI konstantes) |
|------|--------|----------------------------------|
| CORS / OPTIONS / ACAO | `lib/security-audit/cors-audit.test.ts` | `CORS_KNOWN_DEBT_COUNT` (=0) |
| E-pasta galviņu injekcija | `lib/security-audit/email-header-injection.test.ts` | `EMAIL_HEADER_KNOWN_DEBT_COUNT` (=0) |

Reģistrs: `lib/security-audit/known-debt.ts`.

## CORS skartie punkti

| ID | Ceļš | Kas dara | Cross-origin ACAO |
|----|------|----------|-------------------|
| middleware-api-gate | `middleware.ts` | `/api/admin/*` vārti, partneru CSRF | Nē |
| lib-admin-api-gate | `lib/admin-api-gate.ts` | Origin allowlist, OPTIONS/webhook loģika | Nē |
| next-config-security-headers | `next.config.ts` | CSP, HSTS, X-Frame-Options | Nē |
| vercel-json | `vercel.json` | Deploy / crons | Nē |
| api-checkout-route | `app/api/checkout/route.ts` | Checkout POST bez ACAO | Nē |
| api-listing-peek-route | `app/api/listing-peek/route.ts` | Ātrais vērtējums bez ACAO | Nē |

Inventārs: `lib/security-audit/cors-inventory.ts`.

### CORS uzvedība (pēc labojuma)

- Nav `Access-Control-Allow-Origin: *`.
- Admin/partner mutating API ar `Origin: https://evil.example` -> `forbidden_origin` (vai `unauthorized`).
- `OPTIONS` ar svešu `Origin` -> `forbidden_origin`; bez `Origin` -> `next`.
- Rezerves `/api/admin/webhooks/*`: servera POST bez `Origin` -> `next`; ar svešu `Origin` -> `forbidden_origin`.

## E-pasta sūtīšana (SMTP / nodemailer)

Centralizēti caur `lib/email/send-transactional.ts` (`sendSmtpMail`). Inventārs: `lib/security-audit/email-send-inventory.ts`.

### Galviņu aizsardzība

| Lauks | Rīcība |
|-------|--------|
| `subject` | `sanitizeMailSubject`: `\r`/`\n` -> atstarpe |
| `to`, `replyTo` (un masīvi) | `normalizeMailAddressField`: CRLF -> `invalid_mail_*`; `isValidOrderEmail`; atbalsta `Vārds <epasts>`, komatu listi, masīvu, lielos burtus, punycode IDN |
| `replyTo` | viena adrese (komati aizliegti) |
| `from` (env) | tikai CRLF aizliegums; `Vārds <epasts>` saglabājas |

Izsaucēju formātu testi: `lib/email/mail-header-sanitize-callers.test.ts`.
| `send-template-test-email.ts` | `subject` sanitizācija |

Tīrās funkcijas: `lib/email/mail-header-sanitize.ts` (+ `lib/email/mail-header-sanitize.test.ts`).

## Palaišana

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/security-audit/*.ts lib/email/mail-header-sanitize.ts lib/admin-api-gate.ts lib/email/send-transactional.ts lib/messages/send-template-test-email.ts
npx vitest run lib/security-audit/ lib/email/mail-header-sanitize.test.ts lib/admin-api-gate.test.ts lib/email/partner-email-locale.test.ts
```