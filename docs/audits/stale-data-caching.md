# Next.js datu kešošanas un novecojušu datu audits

Datums: 2026-12-04 (atjaunināts 2. solī). Apjoms: `app/**`, `lib/**` (ne HTTP `Cache-Control` galvenes). Parāda reģistrs: `STALE_DATA_KNOWN_DEBT_COUNT` (`lib/stale-data-audit.test.ts`).

## Kā lasīt

| Lauks | Nozīme |
| --- | --- |
| **ID** | Stabilš atsauce tests un nākamajiem labojumiem |
| **Smagums** | `augsts` (klientam vai operācijai redzams/neprātīgs), `vidējs`, `zems` |
| **lēmums Claude/Nils** | Biznesa izvēle (cik ilgi drīkst kešot, vai pieņemam risku) |
| **Statuss** | `atvērts`, `salabots` (šajā PR), `lēmums` (gaida Nila/Claude lēmumu) |

## Kopsavilkums

- Admin RSC lapas lielākoties ir `export const dynamic = "force-dynamic"` - labi.
- `unstable_cache` / `revalidateTag` projektā **netiek lietots**; invalidācija notiek ar `revalidatePath` (tikai blogs + īsti server actions) vai moduļa līmeņa kešiem `lib/**`.
- Galvenie riski: **statiski ģenerētas publiskās lapas** (cenas, FAQ, akcijas slēdzis), **procesa atmiņas kešs serverless** (dažādas instances), **Stripe/draft/blob lasījumu TTL** adminā.

## Pozitīvi (nav SD parāda)

- Publiskie tokeni (`/p/`, `/s/`, `/klienta-atskaite/` u.c.) un gandrīz viss `/admin` marķēts `force-dynamic`.
- Bloga saglabāšana izsauc `revalidatePath` (`app/api/admin/blog-posts/route.ts`).
- Blob lasījumi lielākoties ar `useCache: false`.

---

## Atradumi

### SD-001 - E-pasta/WhatsApp šabloni: mūžīgs servera kešs pēc pirmaās ielādes

- **Fails:rinda:** `lib/messages/message-runtime.ts:6-18`, `lib/messages/message-runtime.ts:21-23`
- **Scenārijs:** Operators adminā labo šablonu «Teksti». Nākamā automātiskā atgādinājuma vai avārijas e-pasta teksts joprojām ir vecais, kamēr serverless instance nav pārstartēta.
- **Smagums:** augsts (klientam aiziet nepareizs teksts)
- **Ieteikums:** Pēc `writeMessageTemplatesDoc` notīrīt arī `warmed` (vai `invalidateMessageTemplatesCache` izsauc no `message-runtime`); izvairīties no mūžīga keša bez invalidācijas.
- **Statuss:** salabots - `MESSAGE_TEMPLATES_RUNTIME_TTL_MS` 15 s + `invalidateMessageTemplatesRuntimeCache` no store (`lib/message-runtime.test.ts`).

### SD-002 - Admin «Sūtīt klientam»: klienta moduļa kešs bez invalidācijas

- **Fails:rinda:** `components/admin/AdminClientSendShell.tsx:27-45`
- **Scenārijs:** Pēc šablonu labošanas «Teksti» cita admin lapa (pasūtījums, dīlera dialogs) turpina rādīt veco šablona tekstu vienā SPA sesijā bez pilnas pārlādes.
- **Smagums:** vidējs
- **Ieteikums:** Eksportēt `clearAdminMessageTemplatesCache()` un izsaukt pēc saglabāšanas `AdminMessageTemplatesPage`; alternatīvi - vienmēr `cache: "no-store"` bez moduļa `templatesDocCache`.
- **Statuss:** salabots - `clearAdminMessageTemplatesClientCache` + izsaukums pēc saglabāšanas/atjaunošanas (`lib/admin-message-templates-client-cache.test.ts`).

### SD-003 - Publiskās `[locale]` lapas: build laika statika (cenas, FAQ, hero)

- **Fails:rinda:** `app/[locale]/layout.tsx:38-40`, `app/[locale]/page.tsx:47-50`, `app/[locale]/biezi-jautajumi/page.tsx`, `app/[locale]/pakalpojumi/page.tsx`
- **Scenārijs:** Pēc cenu vai FAQ teksta izmaiņām `messages/**` vai komponentēs produkcijā vēl stundām/dienām redzama vecā cena līdz jaunam deploy, jo nav `dynamic` / `revalidate`.
- **Smagums:** augsts (publiska cena)
- **Ieteikums:** **lēmums Claude/Nils** - vai publiskajām lapām pietiek ISR (`revalidate` 300-3600), vai `force-dynamic` / `revalidate = 0` akciju periodos; alternatīva - cenu hero tikai caur API ar īsu TTL.
- **Statuss:** lēmums (nav mainīts šajā PR).

### SD-004 - Black Friday slēdzis statiskajā layout

- **Fails:rinda:** `app/[locale]/layout.tsx:105`
- **Scenārijs:** `PROMO_BF_ENABLED` ieslēgts/izslēgts produkcijā, bet josla/pārklājums neparādās vai paliek, jo layout tika ģenerēts build laikā.
- **Smagums:** augsts (akcijas periods)
- **Ieteikums:** **lēmums Claude/Nils** - akciju UI ielādēt klientā no `/api/...` vai marķēt layout/lapas ar `dynamic = "force-dynamic"` akciju logā.
- **Statuss:** lēmums (nav mainīts šajā PR).

### SD-005 - Cenas kodā (`TEST_PRICING_PLANS`) sinhronas ar statisko HTML

- **Fails:rinda:** `lib/test-pricing-plans.ts:33-40`, `components/pricing/ProvinPricingHero.tsx` (caur `HomePricingHero`)
- **Scenārijs:** Mainīts tikai Stripe env vai plāna constants, bet mājaslapas hero joprojām rāda iepriekšējo `priceLabel`, ja nav jauna build.
- **Smagums:** augsts
- **Ieteikums:** Vienot avotu ar checkout API; vai dokumentēt, ka cenu maiņa = obligāts deploy; **lēmums Claude/Nils** par runtime lasījumu.
- **Statuss:** lēmums (nav mainīts šajā PR).

### SD-006 - Stripe pasūtījuma detaļa: līdz 5 min admin kešs bez webhook invalidācijas

- **Fails:rinda:** `lib/admin-stripe-cache.ts:19-21`, `lib/admin-stripe-cache.ts:77-81`, `app/api/webhooks/stripe/route.ts:649` (nav `invalidateStripeSessionCache`)
- **Scenārijs:** Klients samaksā; operators atver pasūtījumu un redz veco `paymentStatus` / laukus no keša (noklusējuma `ADMIN_STRIPE_DETAIL_CACHE_TTL_MS` = 300000).
- **Smagums:** vidējs
- **Ieteikums:** Webhook `checkout.session.completed` izsauc `invalidateStripeSessionCache(sessionId)` un `invalidateStripePaidListCache()`.
- **Statuss:** salabots - `invalidateAdminOrderCachesAfterStripeCheckout` webhook sākumā (`lib/stripe-checkout-admin-cache-invalidate.test.ts`).

### SD-007 - Neapmaksāto saraksts: 15 s kešs, completed webhook neinvalidē

- **Fails:rinda:** `lib/admin-unpaid-orders.ts:23-33`, `app/api/webhooks/stripe/route.ts:644-646` (tikai `checkout.session.expired`)
- **Scenārijs:** Pēc apmaksas pasūtījums vēl līdz ~15 s var parādīties «neapmaksāto» sarakstā/admin panelī.
- **Smagums:** vidējs
- **Ieteikums:** `invalidateUnpaidCheckoutListCache()` arī uz successful checkout notikumiem.
- **Statuss:** salabots (kopā ar SD-006 helper).

### SD-008 - Pasūtījuma melnraksts: 60 s procesa kešs, serverless instances

- **Fails:rinda:** `lib/admin-order-draft-cache.ts:7-34`
- **Scenārijs:** Divi operatori vai retry uz dažādām instances; viens saglabā, otrs līdz TTL beigām lasa veco melnrakstu no atmiņas (nevis Blob).
- **Smagums:** vidējs
- **Ieteikums:** Samazināt TTL admin detaļām, vai pēc PATCH obligāti invalidēt visos ceļos; dokumentēt «vienlaicīga rediģēšana» limits.
- **Statuss:** salabots - noklusējuma TTL 60 s -> 15 s (`lib/admin-order-draft-cache.test.ts`).

### SD-009 - IRISS sludinājumi: 45 s latest/dismissed kešs uz instance

- **Fails:rinda:** `lib/iriss-listings-aggregate-store.ts:60-89`, `lib/iriss-listings-aggregate-store.ts:427-467`
- **Scenārijs:** Pēc `sync-now` citā cilnē/instance saraksts vēl ~45 s rāda vecos Auto1/ATC ierakstus.
- **Smagums:** vidējs
- **Ieteikums:** Pēc veiksmīga sync API atbildes klientā `router.refresh()` jau ir dažviet - paplašināt; serverī pēc rakstīšanas invalidācija jau ir, bet tikai lokālā instance (**serverless**).
- **Statuss:** salabots - noklusējuma TTL 45 s -> 15 s (`lib/iriss-listings-cache-ttl.test.ts`).

### SD-010 - Dīlera coverage KB: 10 min kešs starp instances pēc cron

- **Fails:rinda:** `lib/dealer-coverage-kb-store.ts:26-45`, `lib/dealer-coverage-kb-store.ts:92`
- **Scenārijs:** Cron atjaunina `kb.json` instance A; operators uz instance B admin «Agregātu zināšanas» vēl 10 min rāda veco bāzi.
- **Smagums:** zems līdz vidējs
- **Ieteikums:** Īsāks TTL admin API; vai `?_=` busting pēc manuāla refresh; **lēmums Claude/Nils** vai 10 min ir OK.
- **Statuss:** salabots - TTL 10 min -> 60 s (`lib/dealer-coverage-kb-cache.test.ts`).

### SD-011 - Bloga ISR: līdz 1 h, ja `revalidatePath` neizdodas

- **Fails:rinda:** `app/[locale]/blogs/page.tsx:14-16`, `app/[locale]/blogs/[slug]/page.tsx:15-17`, `app/api/admin/blog-posts/route.ts:19-26`
- **Scenārijs:** Bloga saglabāšana ārpus request konteksta (tests, script) vai try/catch norij kļūdu - apmeklētājs redz vecu ierakstu līdz `revalidate = 3600`.
- **Smagums:** vidējs
- **Ieteikums:** Monitorēt revalidate failures; **lēmums Claude/Nils** par 3600 vs īsāks drošības tīkls.
- **Statuss:** atvērts (lēmums).

### SD-012 - `sitemap.ts`: 1 h nobīde jauniem bloga slug

- **Fails:rinda:** `app/sitemap.ts:5`
- **Scenārijs:** Jauns blogs publicēts, meklētājs vēl stundu neredz URL sitemapā (lapa pati var būt OK ar `dynamicParams`).
- **Smagums:** zems
- **Ieteikums:** `revalidatePath` paplašināt uz sitemap vai īsāks `revalidate`; **lēmums Claude/Nils**.
- **Statuss:** atvērts (lēmums).

### SD-013 - `listing-peek` / B2B partneri: 3 s lasīšanas kešs

- **Fails:rinda:** `lib/listing-peek-store.ts:223-238`, `lib/b2b-partner-store.ts:87-104`
- **Scenārijs:** Žetoni un ātro vērtējumu rindas īsi «atpaliek» pēc intensīva polling (parasti pieņemami).
- **Smagums:** zems
- **Ieteikums:** Atstāt; ja žetoni kļūst kaitīgi, samazināt TTL tikai badge API ceļam.
- **Statuss:** atvērts (pieņemts risks).

### SD-014 - PROVIN KB YAML: procesa `catalogCache`

- **Fails:rinda:** `lib/provin-kb.ts:38`, `lib/provin-kb.ts:241-255`
- **Scenārijs:** YAML fails atjaunināts uz disk/deploy bez procesa restart - AI/KB ceļš lasa veco katalogu.
- **Smagums:** zems (izmaiņas parasti iet ar deploy)
- **Ieteikums:** Pēc deploy pietiek; lokāli - `resetProvinKbCatalogCache()` jau eksistē.
- **Statuss:** atvērts (pieņemts).

### SD-015 - ECB kursi: moduļa kešs uz kalendāro dienu (instance)

- **Fails:rinda:** `lib/currency-eur-convert.ts:62-63`, `lib/currency-eur-convert.ts:96-98`
- **Scenārijs:** Reti - dažādās instances dažāda «šodiena» īsi pēc pusnakts; atskaitēs valūtas markējums atšķiras.
- **Smagums:** zems
- **Ieteikums:** Pieņemams; dokumentēt.
- **Statuss:** atvērts (pieņemts).

### SD-016 - Nav `revalidateTag` / `unstable_cache` shēmas

- **Fails:rinda:** (trūkums visā repo)
- **Scenārijs:** Nākotnes kešošana var nonākt pie nejaušas statikas bez tagu invalidācijas.
- **Smagums:** zems (preventīvs)
- **Ieteikums:** Ja introducē `unstable_cache`, obligāti tagi + invalidācija pie Blob rakstīšanas.
- **Statuss:** atvērts (preventīvs).

### SD-017 - `react/cache` ītrtermiņa dedupe (nav bug, jāzina)

- **Fails:rinda:** `lib/b2b-partner-auth.ts:20`, `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx:43`
- **Scenārijs:** Nav ilgtermiņa novecošana - tikai viena RSC pieprasījuma ietvaros.
- **Smagums:** zems (informācija)
- **Ieteikums:** Nemainīt; nejauši nepārvērst par globālu kešu.
- **Statuss:** atvērts (informācija).

---

## Parāda kopsavilkums

- **17 -> 10** atvērtie `it.todo` (`STALE_DATA_KNOWN_DEBT_COUNT`).
- **Salabots šajā PR:** SD-001, SD-002, SD-006, SD-007, SD-008, SD-009, SD-010.
- **Gaida lēmumu:** SD-003, SD-004, SD-005, SD-011, SD-012.

## Nākamie soļi

1. Publiskās cenas / ISR / BF (SD-003..005) pēc Claude/Nils lēmuma.
2. Bloga un sitemap ISR drošības tīkls (SD-011, SD-012).