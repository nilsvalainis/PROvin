# E2E (Playwright): galvenie ceļi

Maza, stabila kopa (27 testi), kas ķer to, ko vienību testi neredz. Viss ārējais ir viltots, nekādu īstu atslēgu.

## Palaišana

```bash
npm run e2e:build   # next build ar izdomātu vidi (vienreiz, ~5 min)
npm run test:e2e    # ~1 min; pats uzstāda serveri un viltotos pakalpojumus
```

Lokāli, ja Playwright Chromium nav uzstādīts: `E2E_CHROMIUM_PATH=/ceļš/uz/chromium npm run test:e2e`.
Pirms palaišanas aptur savu `next dev` / `next start` uz 4600 un 4510 portiem.

## Drošība (obligāti)

- `e2e/support/env.mjs` būvei un serverim vienmēr uzbūvē TĪRU vidi (`PATH`, `HOME` + izdomātas vērtības). Tā NEPĀRŅEM
  `process.env`, tāpēc `DROPBOX_*`, `STRIPE_*`, `BLOB_*` u.c. īstās atslēgas serverī nenonāk.
- `e2e/support/preload.cjs` (`NODE_OPTIONS=--require`): `api.stripe.com` -> vietējais viltotais Stripe; jebkurš cits ārējais
  `http`/`https`/`fetch` pieprasījums servera procesā tiek bloķēts (hosti ieraksti `/tmp/provin-e2e-blocked.log`).
- Pārlūks (`e2e/support/fixtures.ts`) arī nedrīkst iet uz neko citu kā `localhost` / `127.0.0.1`.
- Repo ir publisks: testos tikai izdomāti dati (`@example.test`, VIN `WVWZZZ3CZJE123456`).
- Servera JSON krātuves raksta uz `.data/` (gitignorēts); pēc testiem tiek dzēsts tikai tas, kas radies palaišanas laikā.

## Viltotie pakalpojumi (`e2e/support/fake-services.mjs`)

- Stripe API: `POST /v1/checkout/sessions` (saglabā pieprasījumu), `GET .../:id` pēc prefiksa
  (`cs_paid_<centi>_x`, `cs_unpaid_x`, `cs_down_x` = 500, citi = `resource_missing`), saraksts un `/__control/seed` apmaksātiem
  pasūtījumiem, ko redz admin.
- SMTP uztvērējs (`fixtures.ts` -> `fake.mails()`). Pagaidām nevienā testā netiek lietots (sk. «Kas nav segts»).

## Ko sedz

| Fails | Ko pārbauda |
|---|---|
| `home-checkout.spec.ts` | sākumlapa 390 un 1280: audits, dīlera dati, «Steidzami» piemaksa, EN valoda, VIN kļūdas, piekrišana |
| `dealer-purpose.spec.ts` | dīlera jautājums «Kāpēc pārbaudi šo auto?»: 4 valodas x 320/390/1280 līdz Stripe metadatiem, bez izvēles, admins |
| `order-steps.spec.ts` | soļu skaitītājs: sākumlapa -> viltots Stripe -> «Paldies» -> skaitļi adminā, viens solis apmeklējumā |
| `paldies.spec.ts` | /paldies: apmaksāts, neapmaksāts/nezināms, Stripe neatbild |
| `admin.spec.ts` | pieteikšanās, saraksts, atvēršana, labojums pēc pārlādes, PDF priekšskats, sūtīšanas logs (adresāts, valoda), otra cilne |
| `telefons-admin.spec.ts` | pasūtījums, saraksts un Ātrā pārbaude 390 px: teksts nepazūd pēc «Atpakaļ», ritināšanas vieta, «atpakaļ» aizver tikai augšējo lapu |
| `telefons-celi.spec.ts` | telefons: «Atpakaļ» bez liekas saglabāšanas, divas cilnes, «Sūtīt» (audits, WhatsApp, dīleris, pielikumi), PDF priekšskats, VIN SCAN, pielikums, FLASH MAX |
| `partner.spec.ts` | partnera pirkums pie dubultklikšķa noraksta atlikumu vienreiz |
| `mobile-320.spec.ts` | 4 valodu sākumlapas 320 px bez horizontālas ritināšanas |

Selektori ir pēc lomas/teksta (`getByRole`, `getByPlaceholder`), nevis CSS klasēm.

## Kas nav segts

- Reāla e-pasta nosūtīšana no admin: PDF "Sūtīt atskaiti" iet caur Vercel Blob + servera Chromium; vajag viltotu Blob (vairāk nekā 50 faili izmanto Blob,
  tas pārslēgtu arī pārējās krātuves uz Blob).
- Stripe webhook (`/api/webhooks/stripe`), Dropbox, relejs, IRISS, B2B demo.
- Servera līmeņa vienlaicīgi pieprasījumi: lokālā failu krātuve nav atomārs CAS (sk. PR apraksts).
