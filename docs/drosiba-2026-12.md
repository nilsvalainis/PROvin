# Drošības konfigurācijas pārbaude (2026-12-04)

Koda pārskats bez produkcijas izsaukumiem. Šajā PR nav mainītas CSP, `next.config` galvenes vai middleware drošības politika; pievienoti Vitest testi, kas fiksē esošo drošo uzvedību.

## Kopsavilkums

| Smagums | Skaits | Galvenā tēma |
|--------|--------|--------------|
| Augsts | 0 | - |
| Vidējs | 4 | CSP tikai daļēji enforcing, rate limit bez Redis, webhook bez throttling, npm Next |
| Zems | 6 | X-Frame/SAMEORIGIN, login `next`, admin HTML innerHTML, CSP report-only unsafe-eval dev |

## Atradumi (pēc smaguma)

### Vidējs

| # | Vieta | Kas konstatēts | Ieteicamais virziens |
|---|--------|----------------|---------------------|
| 1 | `lib/csp.ts`, `next.config.ts` | Pilna CSP ir **Report-Only**; enforcing tikai `frame-ancestors`, `base-uri`, `object-src`. `script-src` ar `'unsafe-inline'` (un dev režīmā `'unsafe-eval'`) ir tikai atskaitēs, ne bloķējot. | Plānot nonce/hash migrāciju pa posmiem; enforcing tikai pēc mērījumiem `/api/csp-report`, lai nesalauztu Stripe/Maps. |
| 2 | `lib/rate-limit.ts` | Bez `UPSTASH_REDIS_REST_*` / `KV_REST_*` limits ir **atmiņā uz vienas instances** (Vercel serverless sadalījums). | Nila lēmums: produkcijā obligāts kopīgs Redis/KV (sk. audits 2026-10). |
| 3 | `app/api/webhooks/stripe/route.ts`, `middleware.ts` | Webhook **nav** rate limit; middleware to netrauc (pareizi parakstam). | Vercel/Stripe IP allowlist vai edge throttling tikai uz `/api/webhooks/stripe` (ne mainīt paraksta loģiku). |
| 4 | `package.json` (`next ^15.5.28`) | `npm audit --omit=dev`: 6 **moderate** (Next image/SVG, Edge HttpOnly header, response forwarding; arī `glob`/`minimatch` caur `archiver`). | Plānot Next patch atjaunināšanu atsevišķā PR; `archiver` major tikai pēc testiem. |

### Zems

| # | Vieta | Kas konstatēts | Ieteicamais virziens |
|---|--------|----------------|---------------------|
| 5 | `next.config.ts` | `X-Frame-Options: SAMEORIGIN` + CSP `frame-ancestors 'self'` (nav `DENY` visai vietnei). | Pietiek ar pašreizējo, ja nav iframe embed prasības; admin HTML dokumentiem jau `DENY` (`lib/csp.ts`). |
| 6 | `next.config.ts` | `Referrer-Policy: strict-origin-when-cross-origin` globāli; konfidenciāli ceļi pārraksta uz `no-referrer`. | OK; turpināt izmantot maršruta specifiskos noteikumus. |
| 7 | `app/admin/login/page.tsx` + `lib/admin-login-next-path.ts` | `?next=` validācija vājāka nekā `sanitizeAdminNextPath` (piem. prefikss `/admin` bez `/` pēc). **Tikai same-origin** ceļi. | Login lapā lietot `sanitizeAdminNextPath` (tests jau dokumentē atšķirību). |
| 8 | Klienta `document.cookie` (`components/admin/AdminSidebar.tsx`, `CookieConsent.tsx`, u.c.) | Nav HttpOnly (paredzēti UI/locale/consent). | Nav jāmaina uz HttpOnly; turpināt nesūtīt sensitīvus tokenus no JS. |
| 9 | `dangerouslySetInnerHTML` | Blog: `sanitizeBlogInlineHtml`; admin komentāri: `sanitizeAdminRichHtml`; JsonLd: JSON escape; CSDD diagramma: servera ģenerēts HTML + iebūvēts CSS; userscript guards: statisks snippets. | Pārskatīt jaunus innerHTML punktus caur sanitizētājiem; CSDD diagrammu turēt tikai admin. |
| 10 | Open redirect | Ārējie redirecti galvenokārt fiksēti ceļi vai `new URL(..., req.url)`; Google login lieto `sanitizeAdminNextPath`. | Pēc #7 labojuma admin `next` sakrist ar OAuth sanitizāciju. |

## Kas ir kārtībā (fiksēts testos)

- **HSTS** produkcijā: `max-age=31536000; includeSubDomains; preload` (`next.config.ts`).
- **X-Content-Type-Options**: `nosniff`.
- **Permissions-Policy**: `camera=(self)` u.c. (`SITE_PERMISSIONS_POLICY`).
- **Admin sesija** (`provin_admin_session`) un **IRISS darbinieks** (`provin_staff_session`): HttpOnly, SameSite=Lax, Secure produkcijā (`lib/session-cookie-options.ts` + testi).
- **Stripe webhook**: bez `stripe-signature` vai ar kļūdainu parakstu -> 400; bez `STRIPE_WEBHOOK_SECRET` -> 500 (`lib/stripe-webhook-route.test.ts`).
- **Rate limit**: `/api/checkout` (IP), `/api/listing-peek` (burst/dienas), `/api/vin-dekoders` (esošie testi); admin login arī limitēts.
- **Stripe webhook** paraksts: `constructEvent` ar noslēpumu (kods `app/api/webhooks/stripe/route.ts`).

## Publisko API rate limiting (īss saraksts)

| API | Mechanisms |
|-----|------------|
| `/api/checkout` | `checkout:{ip}`, 40 / 10 min |
| `/api/listing-peek` | burst 5 / 15 min, diena 3 / 24 h, kontakta limits |
| `/api/vin-dekoders` | IP limits (sk. `lib/vin-dekoders-route.test.ts`) |
| `/api/webhooks/stripe` | Nav (sk. atradums #3) |

## npm audit --omit=dev (2026-12-04)

```
6 moderate severity vulnerabilities
- next <=15.5.28 (3 GHSA)
- glob / minimatch (caur archiver@7)
```

**Nemainīts** šajā uzdevumā (`package-lock.json` netika skarts). **Jāizlemj:** Next patch (`npm audit fix`) atsevišķā PR; `archiver@8` tikai pēc regresijas testiem.

## Vitest testi (šis PR)

- `lib/session-cookie-options.test.ts`
- `lib/stripe-webhook-route.test.ts`
- `lib/checkout-public-rate-limit.test.ts`
- `lib/listing-peek-rate-limit.test.ts`
- `lib/next-security-headers-contract.test.ts`
- `lib/admin-login-next-path.test.ts`

## Jāizlemj Nils / komanda

1. Produkcijā obligāts **Upstash/Vercel KV** rate limit (vidējs risks bez tā).
2. **CSP enforcing** roadmap (Report-Only paliek, kamēr nav nonce).
3. **Next.js** un transitīvo **archiver/glob** atjaunināšanas laiks.
4. Vai **login `?next=`** jāsaskaņo ar `sanitizeAdminNextPath` (zems, same-origin).
5. Vai vajag **webhook throttling** pie Vercel firewall (vidējs DoS slānis).