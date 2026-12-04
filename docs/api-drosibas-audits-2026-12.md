# API drošības audits un testu aptvere (2026-12)

Šis dokuments apkopo `app/api/**/route.ts` inventarizāciju, jaunos Vitest drošības/handler testus un zināmos riskus. Koda labojumi drošības caurumiem šajā PR **nav** veikti (tikai testi un dokumentācija).

## Kopsavilkums: maršruti ar / bez testiem

| Metrika | Pirms (#1535) | Pēc #1540+#1542 | Pēc šī PR (api-testi-4) |
| --- | ---: | ---: | ---: |
| Kopā `route.ts` | 432 | 432 | 432 |
| Ar Vitest (kolokēts `route.test.ts` vai imports `*.test.ts`) | 75 | 141 | 195 |
| Bez atsevišķa testa | 357 | 291 | 237 |

Pilns saraksts ar atzīmi **jā/nē**: [`docs/api-routes-inventory-2026-12.md`](./api-routes-inventory-2026-12.md).

Kategorijas (pēc šī PR - precīzos skaitļus dod `summarizeApiRouteCoverage()`):

| Kategorija | Kopā | Ar testiem (mērķis) |
| --- | ---: | ---: |
| admin | 319 | 136 |
| cron | 28 | 3 |
| checkout | 6 | 6 |
| webhook | 2 | 2 |
| partner | 23 | 23 |
| public | 29 | 24 |
| other (iriss, b2b-demo u.c.) | 25 | 1 |

Skaitļus uztur `lib/api-route-coverage.ts`, `lib/api-route-coverage.snapshot.test.ts` un `scripts/generate-api-routes-inventory.mjs`.

## Jaunie / paplašinātie testi

| Fails | Kas pārbaudīts |
| --- | --- |
| `lib/api-route-inventory.test.ts` | Maršrutu skaits, kategorijas, minimums |
| `lib/api-route-coverage.snapshot.test.ts` | Aptveres reģistrs (minimums pēc apvienotā PR) |
| `lib/api-security-admin-unauthorized.test.ts` | Admin + `/api/ai/analyze`: bez sesijas 401 (paplašināts) |
| `lib/api-security-checkout-route.test.ts` | `/api/checkout`: JSON, VIN, piekrišana, Stripe mock |
| `lib/api-security-stripe-webhook.test.ts` | Stripe paraksts, `constructEvent` mock, bez tīkla |
| `lib/api-security-cron-routes.test.ts` | Visi cron: statisks gate + handler 401 piemēri |
| `lib/api-security-public-forms.test.ts` | Blog komentāri, sample klikšķis, listing-peek, operator-order konfigurācija |
| `lib/api-security-public-routes-extended.test.ts` | ad-visit, blog-views, csp-report, operator-order, provin-select, vin-dekoders/event, client-link |
| `lib/api-security-partner-routes.test.ts` | Visi partneru maršruti: 401 bez sesijas, validācija, session DELETE |
| `lib/api-security-checkout-extra.test.ts` | topup, upsell, mini-csdd (mock CSDD) |
| `lib/api-security-webhooks-relay.test.ts` | Dropbox webhook, autodna/carvertical/traficom/ltab relay Bearer |
| `app/api/admin/dealer-data/refund/route.unauthorized.test.ts` | Refund bez sesijas 401 |
| `lib/api-security-admin-dealer-data-write.test.ts` | Dīlera dati, refund preview, shadow, forecast, send-pdf |
| `lib/api-security-admin-b2b-write.test.ts` | B2B maks (top-up), partner PATCH, demo tenanti |
| `lib/api-security-admin-dealer-check-write.test.ts` | Dīlera pārbaude CRUD auth un validācija |
| `lib/api-security-admin-iriss-pavadzimes-write.test.ts` | Pavadzīmju augšupielāde un dzēšana |
| `lib/api-security-admin-iriss-autoparks-v2-write-more.test.ts` | Autoparks v2 statuss, jauns auto, iegāde/izdevumi |
| `lib/api-security-admin-iriss-logistics-write.test.ts` | Kabinets, pickup, dokumenti, šofera saites, geocode |
| `lib/api-security-admin-iriss-listings-write.test.ts` | Sludinājumu dismiss PATCH |
| `lib/api-security-admin-orders-draft-write.test.ts` | Pasūtījumu draft, atzīmes, neatmaksātie, manuālie sūtījumi, priekšskats |
| `lib/api-security-admin-reports-audit-write.test.ts` | Audita krāsa, zināšanas, report-preview |
| `lib/api-security-admin-client-staff-costs-write.test.ts` | Klientu saites, personāls, izmaksas, IRISS iestatījumi |
| `lib/api-security-admin-iriss-pasutijumi-more-write.test.ts` | IRISS pasūtījumi/piedāvājumi rakstīšana, lomu 403 |

Esošie statiskie admin guardi paliek spēkā: `lib/admin-api-auth-guard.test.ts` (321 admin maršruti).

## Prioritātes zonas

- **Admin**: handler testi bez `getAdminSession` -> 401; pilns statiskais guards visiem admin `route.ts`.
- **Checkout / pasūtījums**: `lib/api-security-checkout-route.test.ts`, `lib/test-pricing-checkout-route.test.ts`, operator-order konfigurācijas pārbaude.
- **Refund**: `route.unauthorized.test.ts` + esošais `refund/route.test.ts` (biznesa loģika ar mock Stripe).
- **Webhook**: `lib/api-security-stripe-webhook.test.ts` (paraksts obligāts).
- **Cron**: `lib/api-security-cron-routes.test.ts`; daļa maršrutu lieto atvasinātus gate (`isAuthorized`, `orderAutoIntakeRouteGate`, `authorizeCostSnapshotCron`) - skatīt zemāk.
- **Publiskās formas**: rate limit / 400 / 404 testi bez PII un bez prod API.

## Konstatētie riski un smagums

| ID | Apraksts | Smagums | Stāvoklis |
| --- | --- | --- | --- |
| AUD-2026-12-01 | Pieci cron maršruti izmanto lokālu `isAuthorized()` vai lib gate, nevis tiešu `cronSecretGate` importu | **Zema** (informatīvi) | Pārbaudīti: `CRON_SECRET` / Bearer obligāts, 401/403. Nav koda cauruma; statiskajā testā iekļauti marķieri. |
| AUD-2026-12-02 | `POST /api/csp-report` bez Bearer (pēc dizaina, pārlūka CSP) | **Zema** | Apzināts: tikai 204, izmēra limits, bez sensitīviem datiem testos. |
| AUD-2026-12-03 | Liela daļa admin maršrutu paļaujas uz middleware + handler `getAdminSession` bez atsevišķa handler testa | **Vidēja** (aptveres trūkums) | Nav atrasts maršruts, kas apiet guard (`admin-api-auth-guard` zaļš). Trūkst tikai vitest handler testu. |
| AUD-2026-12-04 | `POST /api/admin/reports/ai-extract` ar `AI_EXTRACT_DISABLED` atgriež 410 pirms `getAdminSession` | **Zema** (informācija) | Bez sesijas arī 410, nav datu noplūdes. Ieteicams auth pirms feature flag (`it.todo` testā). |

**Nav atklāts** kritiska smaguma cauruma (admin bez auth, cron bez noslēpuma, Stripe webhook bez paraksta), kas prasītu tūlītēju koda labojumu šajā PR.

## Noteikumi testiem

- Bez tīkla, bez Stripe/AI/maksājumu prod, bez īstu VIN/personas datu (tikai publiski jau lietoti testa VIN paraugi).
- Ja nākotnē tests atklāj īstu caurumu: labot **nē**; atzīmēt `it.todo` / `it.skip` un pievienot rindu šajā tabulā.

## Uzturēšana

- Pievienojot jaunu `app/api/.../route.ts`, palaid `lib/api-route-coverage.snapshot.test.ts` un atjauno inventarizācijas MD, ja mainās kopējais skaits.
- Prioritārie prefiksi: `PRIORITY_SECURITY_ROUTE_PREFIXES` `lib/api-route-coverage.ts`.