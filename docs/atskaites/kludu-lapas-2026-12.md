# Kļūdu lapu un error boundary pārklājums (PROVIN `app/`)

Datums: 2026-12-04. Tikai audits (kods nemainīts). Repo: `main` stāvoklis pārbaudei.

## Kopsavilkums

- Repozitorijā **`app/`** ir **četri** Next īpašie faili: `error.tsx` un `global-error.tsx` **nav nekur**; `not-found.tsx` ir **divos** segmentos; `loading.tsx` tikai **admin**.
- Publiskais segments **`app/[locale]/`** ir vienīgais ar pilnvērtīgu 404 (i18n, `messages/*/misc.json`).
- **Admin** un **admin/iriss** bieži sauc `notFound()`, bet gandrīz visur nokļūst Next noklusējuma 404 (angļu, bez PROVIN dizaina), izņemot **`/admin/.../orders/[sessionId]`**, kur ir sava `not-found.tsx`.
- Token segmenti **`/b`**, **`/s`**, **`/p`** (un **`/a`**) apzināti **neizmanto** `notFound()`: nederīgiem tokeniem tiek rādītas **iekšējās “neitrālās”** lapas (LV vai saites valoda).
- **`app/` nav kopējā `layout.tsx`**: vairāki neatkarīgi saknes koki (`RootHtml`, atsevišķi `<html>` token lapām `p/` un `a/`). Tas apgrūtina vienu `global-error.tsx`, bet palielina risku, ka neķerta servera kļūda dod **balto ekrānu** vai **Next noklusējuma kļūdas UI**.

## Arhitektūras piezīme

| Fakts | Detalizācija |
|-------|----------------|
| Nav `app/layout.tsx` | Publika: `app/[locale]/layout.tsx`; admin: `app/admin/layout.tsx`; token: `app/b`, `app/s`, `app/p`, `app/a` u.c. |
| B2B partneru portāls | Nav atsevišķa `app/b2b/`; ceļi **`/{locale}/partneriem/*`** iekš `[locale]` |
| B2B demo | **`/b2b-demo/*`** (`app/b2b-demo/`) atsevišķs hosts/middleware |
| IRISS admin | **`app/admin/iriss/*`** (ne atsevišķs `app/iriss/`) |
| Klientu raporti / izsole | Middleware rewrite uz `klienta-atskaite/` un `izsoles-izvele/` |

## Inventarizācija: īpašie faili pa segmentiem

| Segments | `error.tsx` | `not-found.tsx` | `loading.tsx` | `global-error.tsx` | Valoda / i18n piezīmes |
|----------|-------------|-----------------|-----------------|---------------------|-------------------------|
| **`app/[locale]/`** (publika, t.sk. `partneriem/`, `blogs/`, token `papildinajums/`) | Nav | **`app/[locale]/not-found.tsx`** | Nav | Nav | 404: `useTranslations("Misc")`, `lv`/`en`/`de`/`ru` (`messages/*/misc.json`) |
| **`app/admin/`** (PRO admin, login, uzaicinājums) | Nav | Tikai **`.../orders/[sessionId]/not-found.tsx`** | **`app/admin/loading.tsx`** (LV `sr-only` „Ielādē…”) | Nav | 404: lielākoties Next noklusējums; viena pasūtījuma 404 LV |
| **`app/admin/iriss/`** | Nav | Nav (manto no admin; nav `admin/not-found.tsx`) | **`app/admin/iriss/loading.tsx`** (LV) | Nav | Kā admin |
| **`app/b/`** (BUSINESS saites) | Nav | Nav (`notFound()` netiek lietots) | Nav | Nav | Kļūdas stāvoklis: `ClientLinkNeutralPage` + i18n `clientLinkCopy` |
| **`app/s/`** (audita saites) | Nav | Nav | Nav | Nav | Kā `/b` |
| **`app/p/`** (IRISS piedāvājumi) | Nav | Nav | Nav | Nav | `IrissOfferPublicUnavailable` (LV teksti `lib/iriss-public-availability`) |
| **`app/a/`** (auto koplietošana) | Nav | Nav | Nav | Nav | Kā `/p` |
| **`app/b2b-demo/`** | Nav | Nav | Nav | Nav | `notFound()` pasūtījuma detaļā → Next 404; pārējā LV UI komponentēs |
| **`klienta-atskaite/`**, **`izsoles-izvele/`** | Nav | Nav | Nav | Nav | Invalid skati ar lokālu copy; `try/catch` lapās |
| **`app/dev/`** | Nav | Nav | Nav | Nav | Produkcijā `notFound()` layoutos |
| **`app/api/`** | Nav (nav UI) | - | - | - | JSON / status kodi; nav App Router error boundary |

### Pilns failu saraksts (2026-12-04)

```
app/[locale]/not-found.tsx
app/admin/loading.tsx
app/admin/iriss/loading.tsx
app/admin/(dashboard)/orders/[sessionId]/not-found.tsx
```

## `notFound()` izsaukumi bez atbilstošas lapas tuvumā

Next.js meklē tuvāko `not-found.tsx` augšup pa koku līdz `app/not-found.tsx`. **`app/not-found.tsx` arī nav.**

### Segments ar dabīgu 404 UI

| Vieta | `notFound()` | Piezīme |
|-------|--------------|---------|
| `app/[locale]/layout.tsx:44`, `:92` | Jā | **`[locale]/not-found.tsx`** |
| `app/[locale]/page.tsx:31`, `:49` | Jā | |
| `app/[locale]/[...rest]/page.tsx:5` | Jā (visi nezināmie ceļi) | |
| `app/[locale]/blogs/[slug]/page.tsx:75` | Jā | |
| `app/[locale]/papildinajums/[token]/page.tsx:33`, `:36` | Jā | |
| `app/[locale]/pasutit/page.tsx:41` | Jā | |
| `app/[locale]/lietosanas-noteikumi/page.tsx:55` | Jā | |
| `app/[locale]/privatuma-politika/page.tsx:31` | Jā | |
| `app/[locale]/partneriem/noteikumi/page.tsx:29` | Jā | |
| `app/[locale]/provin-select-pieteikums/page.tsx:25` | Jā | |
| `app/[locale]/vin-dekoders/page.tsx:29` | Jā | |
| `app/[locale]/dev/*` (3 lapas) | Produkcijā | |

### Segments **bez** pielāgota 404 (nokļūst Next noklusējumā)

| Fails | Rinda(-as) | Konteksts |
|-------|------------|-----------|
| `app/b2b-demo/pasutijumi/[id]/page.tsx` | 13 | Pasūtījums demo tenantā nav atrasts |
| `app/admin/(dashboard)/blogs/[slug]/page.tsx` | 24 | Blogs |
| `app/admin/(dashboard)/commission-invoice/[invoiceId]/page.tsx` | 15 | Komisijas rēķins |
| `app/admin/(dashboard)/konsultacijas/[sessionId]/page.tsx` | 27 | Konsultācija |
| `app/admin/(dashboard)/partneri/[id]/page.tsx` | 37, 39 | B2B partneris |
| `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx` | 94 | Ātrā vērtēšana |
| `app/admin/(dashboard)/orders/[sessionId]/page.tsx` | 32, 43 | **Ir** `not-found.tsx` šajā maršrutā |
| `app/admin/iriss/pasutijumi/[id]/page.tsx` | 42, 46 | IRISS pasūtījums |
| `app/admin/iriss/piedavajumi/[id]/page.tsx` | 25, 28 | PD |
| `app/admin/iriss/piedavajumi/[id]/pdf/page.tsx` | 22, 24 | PD PDF |
| `app/admin/iriss/piedavajumi/[id]/skats/page.tsx` | 22, 24 | PD skats |
| `app/admin/iriss/scan/[id]/page.tsx` | 17, 19 | Skenēšana |
| `app/admin/iriss/autoparks-v2/[id]/page.tsx` | 29 | Autoparks |
| `app/admin/iriss/autoparks-v2/[id]/cenu-lapa/page.tsx` | 24 | Cenu lapa |
| `app/admin/iriss/autoparks-v2/[id]/servisa-lapa/page.tsx` | 20 | Servisa lapa |
| `app/dev/admin-mobile-shell/layout.tsx` | 22 | Produkcijā |
| `app/dev/pro-order-rail-preview/layout.tsx` | 14 | Produkcijā |

### Token maršruti: **nav** `notFound()` no `next/navigation`

| Fails | Risinājums |
|-------|------------|
| `app/b/[token]/page.tsx` | `Unavailable` → `ClientLinkNeutralPage` |
| `app/s/[token]/page.tsx` | Kā `/b` |
| `app/p/[token]/page.tsx`, `app/p/d/[token]/page.tsx` | `IrissOfferPublicUnavailable` |
| `app/a/[token]/page.tsx` | `IrissCarSharePublicUnavailable` / `Sold` |
| `app/p/[token]/photo/[attachmentId]/route.ts` | Lokāla funkcija → HTTP 404 (ne UI) |

## `redirect()` izsaukumi

`redirect()` **nepras** `not-found.tsx`. Būtiskākie UI segmenti:

| Segments | Piemēri (fails:rinda) |
|----------|------------------------|
| Admin auth | `app/admin/(dashboard)/layout.tsx:24`, `app/admin/iriss/layout.tsx:60`, `app/admin/login/page.tsx:33`, `:37` |
| Admin loģika | Pasūtījumi, autoparks, dīlera dati, staff mājas ceļš |
| B2B demo | `app/b2b-demo/page.tsx:11`, `login/page.tsx:13`, `users/page.tsx:12` |
| Publika | `app/[locale]/pasutit/page.tsx:61`, `partneriem/konts/layout.tsx:25`, `partneriem/page.tsx:45` |
| Route handlers | `NextResponse.redirect` (`app/b/p/`, `app/apmaksa/`, OAuth callback) |

Middleware **`middleware.ts:140-141`**: `b2bDemo.action === "not_found"` atgriež **vienkāršu tekstu** `Not Found` (angļu), ne App Router `not-found.tsx`.

## Servera komponentu kļūdas un ceļš līdz `global-error`

- **`app/**/page.tsx` un `layout.tsx`**: nav tieša `throw` (pārbaude repozitorijā).
- **`error.tsx` / `global-error.tsx`**: **nav** - jebkura **neķerta** asinhronā kļūda renderī kritīs līdz Next noklusējuma error UI (produkcijā bieži minimāls / angļu).

### Labas prakses piemēri (iekšējā apstrāde)

| Fails | Rinda | Uzvedība |
|-------|-------|----------|
| `app/admin/(dashboard)/orders/[sessionId]/page.tsx` | 16-28, 41-51 | `AdminOrderDetailPageFallback` + `notFound()` |
| `app/admin/iriss/pasutijumi/page.tsx` | 30-48 | `loadError` LV teksts |
| `app/klienta-atskaite/[locale]/[token]/page.tsx` | 37-46 | `try/catch` → `ClientReportLinkInvalidView` |
| `app/izsoles-izvele/[locale]/[token]/page.tsx` | 50+ | `try/catch` → `AuctionArchiveInvalidView` |
| `components/admin/AdminOrderWorkspaceErrorBoundary.tsx` | 35+ | Klienta error boundary tikai pasūtījuma darba zonai (LV) |

### Riska punkti (nav `try/catch`, var sasniegt noklusējuma error)

| Prioritāte | Fails:rinda | Apraksts |
|------------|-------------|----------|
| P1 | `app/[locale]/layout.tsx:97-99` | `getMessages()` / `getTranslations()` - krits visai publiskajai lapai zem locale |
| P1 | `app/admin/(dashboard)/layout.tsx:36-37` | `getRequestOrigin()`, `needsUrgentCompanyLegalOnAdmin()` visam PRO admin čaulai |
| P1 | `app/admin/iriss/layout.tsx:71` | `getRequestOrigin()` admin IRISS čaulai |
| P2 | `app/b/[token]/page.tsx:59` | `readBusinessLinkByToken` u.c. krātuves izsaukumi |
| P2 | `app/s/[token]/page.tsx:68` | `readClientLinkByToken` |
| P2 | `app/p/[token]/page.tsx:34-43` | `irissOfferLinkTokenNotCurrent`, `loadIrissOfferPublicView` |
| P2 | `app/a/[token]/page.tsx:29-32` | `loadIrissCarSharePublicView`, `irissCarShareTokenSold` |
| P2 | `app/[locale]/papildinajums/[token]/page.tsx:49+` | Pēc `notFound()` filtriem: `getCheckoutSessionDetail` un tālāk |
| P2 | `app/admin/(dashboard)/konsultacijas/[sessionId]/page.tsx:25-31` | `getConsultationSessionDetail`, draft nolasīšana |
| P3 | `app/b2b-demo/*/page.tsx` | `ensureB2bDemoSeed()` / store (reti, bet bez error.tsx) |

### `global-error` īpašs gadījums

Bez `app/global-error.tsx` un bez vienotas saknes `layout` kļūdas **token segmentos** (`p/`, `a/` ar savu `<html>`) un **admin** var neparādīt pat `[locale]` stilu. Klientam iespējams **tukšs logs** vai **Next iebūvēts error**, nevis PROVIN zīmols.

## Valodu kopsavilkums

| Joma | Valoda |
|------|--------|
| Publiskais 404 | i18n (`Misc.notFoundHeading`, u.c.) |
| Admin loading | LV (`sr-only`) |
| Admin order 404 | LV cietie teksti |
| Admin pārējais 404 / error | Nav pielāgots (parasti angļu Next) |
| `/b`, `/s` neitrālā | `client-link-i18n` (LV + atbalstītās valodas) |
| `/p`, `/a` | LV (`lib/iriss-public-availability`, komponenti) |
| `klienta-atskaite`, `izsoles-izvele` | Locale copy failos / komponentēs |
| Middleware B2B demo 404 | Angļu `Not Found` (`middleware.ts:141`) |
| Admin UI kopumā | LV (noteikums; nav attiecināms uz Next 404/error noklusējumu) |

## Prioritāšu ieteikumi (bez implementācijas)

| # | Ieteikums | Pamatojums | Orientieris |
|---|-----------|------------|-------------|
| 1 | **`app/admin/not-found.tsx`** (LV, admin čaulas stils) | >15 `notFound()` admin/iriss bez pielāgotas lapas | Jauna fails; ne `orders/[sessionId]` (jau ir) |
| 2 | **`app/admin/error.tsx`** (LV, pogas „Mēģināt vēlreiz” / uz dashboard) | Nav neviena `error.tsx`; admin logs ilgi ielādējas | `app/admin/error.tsx:1` |
| 3 | **`app/[locale]/error.tsx`** (i18n) | Publikas `layout` var vākt visu koku | `app/[locale]/layout.tsx:97` riska zona |
| 4 | **`app/b2b-demo/not-found.tsx`** | `pasutijumi/[id]/page.tsx:13` | `app/b2b-demo/not-found.tsx` |
| 5 | Token **`/b` `/s` `/p` `/a`**: `error.tsx` vai `try/catch` kā `klienta-atskaite` | Krātuves kļūda = noklusējuma error | `app/b/[token]/page.tsx:59`, `app/s/[token]/page.tsx:68`, `app/p/[token]/page.tsx:42`, `app/a/[token]/page.tsx:29` |
| 6 | **`app/global-error.tsx`** (minimāls LV, `<html>`/`<body>`) | Daudz sakņu layoutu | Projekta sakne `app/global-error.tsx` |
| 7 | Middleware B2B demo 404 latviski vai rewrite uz statisku LV lapu | Angļu teksts klientam neredzamā hostā | `middleware.ts:141` |
| 8 | **`app/[locale]/loading.tsx`** (zemākā prioritāte) | Tikai admin loading šobrīd | Salīdzināt ar `app/admin/loading.tsx` |
| 9 | Paplašināt **order** paraugu | `AdminOrderDetailPageFallback` + `not-found` | Piem., `atras-vertesanas/[id]`, `konsultacijas/[sessionId]` |

## Ko šī atskaite neietver

- `app/api/**` JSON kļūdu ķermeņi un statusi (atsevišķs temats).
- E2E manuāla pārbaude produkcijā (lietotāja prasība: prod neizmantot).
- Klienta komponentu error boundary ārpus `AdminOrderWorkspaceErrorBoundary`.

---

*Sastādīts automātiskai inventarizācijai no `app/` failu sistēmas un `notFound`/`redirect`/`throw` meklējumiem.*