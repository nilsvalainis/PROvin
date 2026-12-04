# Publisko API ievades validācijas audits (2026-12)

Apjoms: `app/api/**` maršruti **bez** `app/api/admin/**` (admin vārti middleware). Nav aptverti `webhooks/stripe` un checkout **cenu** loģikas labojumi.

Kanons laukiem: `lib/order-field-validation.ts`, jauniem JSON griestiem: `lib/public-api-input.ts`.

## Kopsavilkums

| Kategorija | Skaits (apt.) | Piezīmes |
|------------|---------------|----------|
| Klientu JSON formas (checkout, vērtējumi, blogi) | 12 | Galvenokārt rate limit + lauku validācija |
| Token / slepena saite (atskaite, saites, IRISS) | 8 | Tokens + rate limit; dažiem body griesti |
| B2B partneris (publiska reģistrācija / lead) | 10+ | Sesija vai Turnstile; CSRF origin partner POST |
| Aizsargāti ar Bearer / relay (cron, webhook, IRISS Aivars) | 60+ | Nav “anonīmi publiski”, bet nav admin sesijas |
| B2B demo (`demo.provin.lv`) | 12 | Demo parole / bootstrap rate limit |

**E-pasta HTML:** administratīvās vēstules no publiskām formām izmanto `esc()` / `escHtmlMail()` (`lib/email/html-templates.ts`, `lib/email/send-transactional.ts`). IRISS jautājumu e-pasts: `irissOfferQuestionHtml` ar `esc(opts.question)`.

## Labojumi šajā zarā (droši, ar testiem)

| Maršruts | Kas pievienots |
|----------|----------------|
| `POST /api/checkout` | JSON ķermenis ≤32 KiB (`readPublicJsonBody`); e-pasts/tālrunis/saite apgriezti (`clipOrder*`, `canonicalizeListingUrl`) |
| `POST /api/operator-order` | Tas pats JSON + kontaktu apgriešana |
| `POST /api/client-link/checkout` | Kontaktu apgriešana `validateClientLinkSubmission` |
| `POST /api/blog-comments` | JSON ≤12 KiB |
| `POST /api/blog-views` | JSON ≤4 KiB |
| `POST /api/iriss-offer-link/respond` | Ķermenis ≤8 KiB (kā `/api/iriss-piedavajums/respond`) |
| `POST /api/partner/register` | `locale` tikai no `routing.locales`, citādi `lv` |
| `parseOptionalCheckoutEmail` | `clipOrderEmail` pirms validācijas (test-pricing) |

Testi: `lib/public-api-input.test.ts`, `lib/checkout-route.test.ts`, `app/api/blog-comments/route.test.ts`, `lib/iriss-offer-link-respond-route.test.ts`, papildināti `order-field-validation`, `test-pricing-checkout-email`, `b2b-partner-invite-api`.

## Detalizēta tabula (galvenie publiskie maršruti)

Atzīmes: **RL** = rate limit; **TS** = Cloudflare Turnstile; **Auth** = kāds autentifikācijas slānis.

| Maršruts | Auth | Validācija (īsumā) | RL | Risks | Labots |
|---------|------|-------------------|-----|-------|--------|
| `POST /api/checkout` | Nav | VIN/plate, e-pasts, tālrunis, saite, PTN, locale enum, name/notes garums | Jā | Liels JSON (mazināts) | Jā |
| `POST /api/checkout/test-pricing` | Nav | Plāns publisks, avota lapa, VIN, piekrišana, opc. e-pasts | Jā (memory) | Cenu loģika netika mainīta | Nē |
| `POST /api/checkout/mini-csdd` | Nav | VIN/plate | Jā | CSDD izsaukums (rate limit) | Nē |
| `POST /api/checkout/upsell` | Upsell tokens | Token, valoda, dealer consent | Jā | Nav | Nē |
| `POST /api/client-link/checkout` | Token saite | `validateClientLinkSubmission` | Jā | Lieli lauki (clip) | Jā |
| `POST /api/business-link/checkout` | Token | Business link validācija | Jā | Nav | Nē |
| `POST /api/listing-peek` | Nav | E-pasts, tālrunis, saite, VIN, heardAbout enum | Jā | Admin e-pasts ar `escHtmlMail` | Nē (OK) |
| `POST /api/provin-select-consultation` | Feature flag | Vārds, e-pasts, tālrunis, ziņa garums | Jā | HTML escaped | Nē (OK) |
| `POST /api/operator-order` | `operatorKey` | Kā checkout kontakti + atslēga | Jā | Liels JSON | Jā |
| `GET/POST /api/blog-comments` | Nav | Slug, vārds 2-80, komentārs 2-4000, honeypot | Jā (POST) | Body izmērs | Jā (POST) |
| `POST /api/blog-views` | Nav | Slug no kataloga | Jā | Body izmērs | Jā |
| `POST /api/sample-report-click` | Nav | Bez ievades (skaitītājs) | Jā | Zems | Nē |
| `POST /api/ad-visit` | Nav | `parseAdVisitIncrement` | Jā | Zems | Nē |
| `GET /api/vin-dekoders` | Nav | `q` ≤40, plate/VIN, src enum | Jā | CSDD kvota atsevišķi | Nē |
| `POST /api/vin-dekoders/event` | Nav | `cta`/`src` enum | Jā | Nav | Nē |
| `POST /api/csp-report` | Nav | Body ≤16 KiB, CSP kopsavilkums | Nē | Zems | Nē (OK) |
| `GET /api/atskaite/[token]` | Token | PDF rate limit | Jā | Nav | Nē |
| `POST /api/iriss-piedavajums/respond` | Token + same-origin | Action enum, body ≤8 KiB, jautājuma garums | Jā | HTML escaped notify | Nē (OK) |
| `POST /api/iriss-offer-link/respond` | Token + same-origin | Action enum | Jā | Body bez griesta | Jā |
| `POST /api/partner/lead` | Nav | Lead lauki, locale enum, Turnstile | Jā + **TS** | HTML escaped | Nē (OK) |
| `POST /api/partner/register` | Invite token | Partner lauki, parole, noteikumi | Jā | Nederīga locale | Jā |
| `POST /api/partner/login` | Nav | E-pasts, parole, Turnstile | Jā + **TS** | Brute force (account RL) | Nē |
| `POST /api/partner/*` (sesija) | Partner cookie | Atsevišķi maršruti | Daļēji | CSRF origin middleware | Nē |
| `POST /api/b2b-demo/login` | Demo parole | Parole | Jā | Demo vide tikai | Nē |
| `POST /api/ai/analyze` | **Admin sesija** | Teksts obligāts | Nē | Nav publisks | N/A |
| `GET/POST /api/cron/*` | `Bearer CRON_SECRET` | Nav lietotāja ievades | Nē | Secret rotation | Nē |
| `POST /api/webhooks/stripe` | Stripe paraksts | (neauditēts šeit) | N/A | N/A | Nē |
| `POST /api/ecsdd/*`, relay callbacks | Bearer token | Servisa līgums | N/A | Token | Nē |
| `POST /api/iriss/aivars/*` | Aivars API token | Iekšējais | N/A | Token | Nē |

## Atvērti riski (ne laboti šajā zarā)

1. **Partner API GET/POST ar sesiju** (`/api/partner/orders` u.c.) - atkarīgs no partner paroles stipruma; rate limit ne visur uz lasīšanu.
2. **`POST /api/checkout/test-pricing`** - nav `readPublicJsonBody` (var pievienot atsevišķi, neaiztiekot cenu).
3. **B2B demo** maršruti bez RL uz dažiem GET - zems risks demo hostā.
4. **Subjects ar lietotāja `companyName`** e-pastā - teksts, ne HTML; injection risks zems.

## Pārbaude

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint <mainītie faili>
npx vitest run lib/public-api-input.test.ts lib/checkout-route.test.ts app/api/blog-comments/route.test.ts lib/iriss-offer-link-respond-route.test.ts lib/order-field-validation.test.ts lib/test-pricing-checkout-email.test.ts lib/b2b-partner-invite-api.test.ts
```

Ziņai: Andris.