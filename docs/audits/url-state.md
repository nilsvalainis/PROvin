# URL stāvokļa un pārlūka «Atpakaļ» audits (1. solis)

Datums: 2025-12-04. Apjoms: PROVIN admin (PRO), IRISS admin, publiskās lapas. Tikai audits - produkta koda izmaiņas šajā solī nav.

Metode: statiska koda pārbaude (`useSearchParams`, `router.push` / `router.replace`, SSR `searchParams`, `history.pushState`, middleware `next`, sensitīvi parametri). Nav reāla pārlūka vai tīkla testu.

## Kopsavilkums

| Joma | Stāvoklis URL | Atpakaļ / ritināšana | Piezīmes |
|------|---------------|----------------------|----------|
| PRO pasūtījumu saraksts | Daļēji (`q`, `sort`, `limit`, `show_all`, `view`, `arh`, `ielase`, `termins`) | Atpakaļ no pasūtījuma bieži zaudē filtrus; nav scroll saglabāšanas | Krāsu un ielases čipi lielākoties nav URL |
| IRISS sludinājumi | Labi (sort, view, src, cena, `listing`) | `listing` + `popstate` paraugs | Cilnes / meklētājs galvenokārt localStorage |
| IRISS loģistika | Daļēji (`car`, `view` no Autoparka) | Skats un meklēšana nav URL | |
| IRISS autoparks kabinets | Cilne `?t=` | `replace` bez scroll | Nederīgs `t` nokrīt uz pamatdatiem |
| Ātrie vērtējumi | `tab`, `q` SSR | `replace` meklēšanā | |
| Publiskā pasūtīšana | VIN, `atcelts` | `session_id` tiek tīrīts pēc apmaksas | |
| Pieteikšanās | `next` ar ceļu | Middleware saglabā query; layout backup nē | |

---

## Atradumi

### URL-001 · PRO · rezultāta krāsas filtrs nav URL

| | |
|---|---|
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:852-1038` |
| **Scenārijs** | Operators izvēlas segmentu «Sarkans» / «Bez» desktop vai mobilajā čipu joslā, atver pasūtījumu `/admin/orders/{id}`, pārlādē lapu vai kopē saiti. |
| **Risks** | Filtrots skats nepārdzīvo pārlādi, kopīgu saiti vai atgriešanos, ja komponents atjaunojas (Atpakaļ uz sarakstu atiestata `colorFilter` uz `all`). |
| **Ieteikums** | Pievienot whitelist parametru (piem. `rez=green|orange|red|none`) un sinhronizēt ar `router.replace`, `{ scroll: false }`. |

### URL-002 · PRO · ielases filtrs tikai lasa URL, bet ne raksta

| | |
|---|---|
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:855-857, 1082-1084`; `lib/admin-pro-today.ts:13-21` |
| **Scenārijs** | Saite no «Šodien» atver `?ielase=nav-nosutiti`. Operators mobilajā pārslēdz uz «Kļūdas», pēc tam kopē URL vai atgriežas no pasūtījuma. |
| **Risks** | URL paliek ar veco `ielase`; Atpakaļ / pārlāde rāda nepareizu filtru. |
| **Ieteikums** | Katrai čipu izmaiņai atjaunināt vai dzēst `ielase` caur `router.replace` (kā jau darīts ar `q`). |

### URL-003 · PRO · skats «Neapmaksāti» nomētājumus

| | |
|---|---|
| **Fails:rinda** | `components/admin/AdminOrdersViewSwitch.tsx:38-41`; `components/admin/AdminOrdersTable.tsx:631` |
| **Scenārijs** | Sarakstā ir `?q=VIN123&sort=oldest&show_all=1`. Operators pārslēdz uz «Neapmaksāti». |
| **Risks** | `unpaidHref` veido tikai `?view=unpaid`; meklēšana un kārtošana pazūd. Atpakaļ no neapmaksātā pasūtījuma to pašu zaudē. |
| **Ieteikums** | `unpaid` skatā saglabāt `q`/`sort` (un atgriežoties - visus iepriekšējos parametrus), vai apzināti dokumentēt kā «lēmums». **lēmums Claude/Nils** |

### URL-004 · PRO · programmatiska atgriešanās uz tukšu sarakstu

| | |
|---|---|
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:7032-7051`; `lib/admin-orders-list-flash.ts:7` |
| **Scenārijs** | Pēc «Sūtīt klientam» workspace izsauc `router.push("/admin/dashboard")` bez query. |
| **Risks** | Operators zaudē meklēšanu / lapošanu, pat ja pirms tam strādāja ar filtrētu sarakstu. (Pārlūka Atpakaļ uz iepriekšējo `?q=` joprojām var strādāt.) |
| **Ieteikums** | Atgriešanās laikā rekonstruēt `next` no `sessionStorage` vai `document.referrer` query, vai lietot `router.back()` ja navigācija nāca no saraksta. |

### URL-005 · PRO · nav saraksta ritināšanas atjaunošanas

| | |
|---|---|
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:1169, 1490` (nav `scrollRestoration` / `sessionStorage`); salīdzini `components/admin/IrissPavadzimesListClient.tsx:130-135` |
| **Scenārijs** | Operators ritina garu pasūtījumu sarakstu, atver rindu, spiež pārlūka Atpakaļ. |
| **Risks** | Atkarībā no pārlūka un App Router atkalrindojuma skats var atvērties augšā, ne tur, kur bija rinda. |
| **Ieteikums** | Vienoties par paraugu: `sessionStorage` + `scrollRestoration` vai virtualizēt sarakstu ar stabilu `limit` URL (salīdzināt ar IRISS `?wb=`). **lēmums Claude/Nils** |

### URL-006 · Admin · `x-admin-intended-path` bez query

| | |
|---|---|
| **Fails:rinda** | `middleware.ts:262-263`; `lib/admin-auth.ts:157-161`; `app/admin/(dashboard)/layout.tsx:18-24` |
| **Scenārijs** | Reti: lapas `requireAdminPage` vai layout redirect, ja middleware galvene ir tikai `pathname` (bez `?listing=` u.c.). |
| **Risks** | `next` pēc login zaudē query daļu, salīdzinot ar `adminLoginRedirect`, kas iekļauj `pathname+search` (`middleware.ts:105-109`). |
| **Ieteikums** | Middleware galvenē glabāt `pathname + search` vai `nextUrl.search` kopā ar intended path. |

### URL-007 · Admin login · middleware saglabā pilnu `next` (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `middleware.ts:105-109`; `app/admin/login/page.tsx:21-24` |
| **Scenārijs** | Nelogots lietotājs atver `/admin/orders/cs_test?q=demo`, nonāk uz login ar `next`, piesakās. |
| **Risks** | Zems, ja `next` paliek `/admin` prefiksā (open redirect bloķēts). |
| **Ieteikums** | Regresijas tests: dziļā saite ar query pēc login atver to pašu resursu. |

### URL-008 · PRO meklēšana · `replace` + debounce (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `components/admin/AdminOrdersSearchBar.tsx:19-29, 32-39`; `components/admin/AdminOrdersTable.tsx:578-598` |
| **Scenārijs** | Operators raksta VIN meklētājā. |
| **Risks** | Nav bezgalīgas vēstures no katra burta (`replace`, ne `push`). |
| **Ieteikums** | Saglabāt kā standartu citiem meklētājiem; pārbaudīt, ka desktop un mobile ne dubulto konfliktējošus `replace` (divas komponentes lasa vienu `q`). |

### URL-009 · PRO SSR · `parseAdminOrdersQuery` validācija (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `lib/admin-orders-page-query.ts:21-37`; `app/admin/(dashboard)/dashboard/page.tsx:51-71` |
| **Scenārijs** | `?q=<script>&sort=evil&limit=-1&page=-1`. |
| **Risks** | `q` apgriezts 100 simbolos; `sort` tikai `oldest` vai noklusējums; `limit` normalizēts uz lapas izmēru. Nav tiešas XSS caur SSR tekstu. |
| **Ieteikums** | Pievienot vitest par edge case; optional brīdinājums UI, ja `limit` tika ignorēts. |

### URL-010 · PRO · `?arh=` bez whitelist

| | |
|---|---|
| **Fails:rinda** | `app/admin/(dashboard)/dashboard/page.tsx:229-235` |
| **Scenārijs** | `?arh=../../x` vai `?arh=foo`. |
| **Risks** | Serveris filtrē uz tukšu kopumu (neviena rinda neatbilst) - mulsinoši, ne drošības caurums. |
| **Ieteikums** | Parsēt ar to pašu `AuctionArchiveStatus` whitelist kā čipiem; nederīgu vērtību ignorēt un rādīt visus. |

### URL-011 · Admin login · e-pasts URL joslā

| | |
|---|---|
| **Fails:rinda** | `app/admin/login/page.tsx:19, 153`; `lib/admin-login-prefill.ts:4-8` |
| **Scenārijs** | Uzaicinājuma saite `?email=operators@example.com`. |
| **Risks** | Prefill ir validēts (`isValidOrderEmail`), bet e-pasts paliek vēsturē, referrer logos, ekrānuzņēmumos. |
| **Ieteikums** | Īstermiņā: vienreizējs tokens `?invite=` nevis e-pasts; vai pēc hidratācijas `replace` bez `email`. **lēmums Claude/Nils** |

### URL-012 · Publiska · Stripe `session_id` tīrīšana (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `app/[locale]/paldies/layout.tsx:4-11`; `lib/thanks-session.ts:232-239` |
| **Scenārijs** | Pēc apmaksas redirects uz `/lv/paldies?session_id=cs_test_...`. |
| **Risks** | ID nonāk httpOnly sīkdatnē; URL tūlīt tīrīts ar `history.replaceState`. |
| **Ieteikums** | Regresijas tests snippetam; nekopēt `session_id` citās publiskās plūsmās. |

### URL-013 · Next.js · `useSearchParams` bez `Suspense`

| | |
|---|---|
| **Fails:rinda** | `app/admin/(dashboard)/dashboard/page.tsx:355-369` (bez `Suspense` ap `AdminOrdersTable` / `AdminOrdersSearchBar`); `app/admin/iriss/autoparks-v2/[id]/page.tsx:44-50` (`AutoparksV2Cabinet`); `components/admin/AdminOrdersViewSwitch.tsx:7-9` |
| **Scenārijs** | `next build` / statiskā analīze. |
| **Risks** | Build brīdinājumi, CSR bailout, SEO admin nav kritiski, bet tehniski parāds. |
| **Ieteikums** | Ietīt komponentes ar `Suspense` (kā `app/admin/iriss/sludinajumi/page.tsx:38-51` un `AdminDealerCheckServerPage.tsx:58-69`). |

### URL-014 · IRISS sludinājumi · `listing` + `popstate` (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `components/admin/IrissSludinajumiListClient.tsx:530-566` |
| **Scenārijs** | Operators atver sludinājuma paneli, spiež pārlūka Atpakaļ. |
| **Risks** | Zems - URL un UI sinhroni ar `pushState` / `popstate`. |
| **Ieteikums** | Izmantot kā paraugu PRO modāļiem / paneliem. |

### URL-015 · IRISS sludinājumi · deep link bez vēstures ieraksta

| | |
|---|---|
| **Fails:rinda** | `components/admin/IrissSludinajumiListClient.tsx:850-857` vs `532-541` |
| **Scenārijs** | E-pasta saite `.../sludinajumi?listing=veh_01` atver paneli; pirmais Atpakaļ aizver visu lapu, ne paneli. |
| **Risks** | UX atšķirīgs no iekšējās navigācijas. |
| **Ieteikums** | Vai `pushState` arī deep link, vai atstāt kā ir. **lēmums Claude/Nils** |

### URL-016 · IRISS sludinājumi · cilnes un meklētājs ārpus URL

| | |
|---|---|
| **Fails:rinda** | `components/admin/IrissSludinajumiListClient.tsx:291, 275-278, 342-347, 717` |
| **Scenārijs** | Cilne «Pazuduši», meklēšanas teksts, «Paslēpt tehnisko», datu kopa Scan vs Pasūtījumi - pārlāde. |
| **Risks** | Kopīgas saites un Atpakaļ nerāda to pašu sarakstu; daļa prefs `localStorage` (`DATASET_STORAGE_KEY`). |
| **Ieteikums** | Parametri `tab`, `q`, optional `ds=scan`; prefs kā fallback tikai, ja URL tukšs. |

### URL-017 · IRISS loģistika · skats un meklēšana lokāli

| | |
|---|---|
| **Fails:rinda** | `components/admin/iriss-logistika/IrissLogistikaClient.tsx:133, 236-241, 865-936` |
| **Scenārijs** | Filtrs «Šodien» / «Arhīvs», meklēšana pēc VIN, pārlāde vai saite uz `/admin/iriss/logistika`. |
| **Risks** | `?car=` un `?view=` (no Autoparka) strādā; pārējais stāvoklis zudīgs. |
| **Ieteikums** | `?skats=today|due|active|archive` un `?q=` ar `replace`. |

### URL-018 · IRISS autoparks · kabineta cilne URL (pozitīvs)

| | |
|---|---|
| **Fails:rinda** | `components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx:76-79`; `lib/iriss-autoparks-v2-cabinet-tabs.ts:41-59` |
| **Scenārijs** | `?t=vesture`, `?t=<script>`, `?t=csdd` bez tiesībām. |
| **Risks** | Nederīgs tab nokrīt uz `pamatdati`; `router.replace` neaudzē vēsturi. |
| **Ieteikums** | Turpināt šo paraugu; pievienot Suspense (sk. URL-013). |

### URL-019 · IRISS pavadzīmes · daļējs URL atbalsts

| | |
|---|---|
| **Fails:rinda** | `components/admin/IrissPavadzimesListClient.tsx:128-145, 225-227, 388-390` |
| **Scenārijs** | `?wb=` ritina līdz rindai; `?extend=` atver pagarināšanu. PDF priekšskatījums un skats «Arhīvs» / «Pašreizējie» - tikai React state. |
| **Risks** | Atpakaļ no PDF modāļa atgriež sarakstā, bet ne vienmēr ar to pašu skatu. |
| **Ieteikums** | Optional `?view=archive`; modālim `?pdf=` ar `replace` + Atpakaļ. |

### URL-020 · Ātrie vērtējumi · tab un meklēšana SSR

| | |
|---|---|
| **Fails:rinda** | `app/admin/(dashboard)/atras-vertesanas/page.tsx:67-85`; `components/admin/AdminListingPeekMobileFilters.tsx:27-44` |
| **Scenārijs** | Kopēt saiti ar `?tab=completed&q=test@example.com`, mobilā meklēšana. |
| **Risks** | Tab whitelist caur `TABS`; `q` nav garuma limits SSR (tikai filtrs klienta pusē) - DoS mazs risks admin vidē. |
| **Ieteikums** | `q.trim().slice(0, 100)` serverī; desktop meklētājs ar to pašu `replace` kā mobile. |

### URL-021 · Ātrā pārbaude / VIN scan · dziļās saites

| | |
|---|---|
| **Fails:rinda** | `app/admin/(dashboard)/vin-scan/page.tsx:33-54`; `app/admin/(dashboard)/dilera-dati/page.tsx:8-11`; `lib/dealer-check.ts:230-240` |
| **Scenārijs** | `/admin/vin-scan?vin=ZZ999EXAMPLE0001&id=safe_id&skats=dilera` pēc staff login ar `next`. |
| **Risks** | VIN normalizēts; `id` caur `isSafeDealerCheckId`; `skats=dilera` tikai admin. |
| **Ieteikums** | Regresijas tests staff + admin ceļiem; dokumentēt WhatsApp šablonus ar pilnu URL. |

### URL-022 · Publiskā pasūtīšana · VIN un atcelšana

| | |
|---|---|
| **Fails:rinda** | `components/pricing/ProvinPricingHero.tsx:52-57, 196-207`; `app/[locale]/pasutit/page.tsx:11-36` |
| **Scenārijs** | Saites ar VIN (`publicOrderVinFromQuery`), `?atcelts=1` pēc Stripe atcelšanas, operators `?key=` lapa. |
| **Risks** | VIN URL ir paredzēts (bez maksas pārbaude); operators `key` nav secrets repo testos. `Suspense` hero param sync iekšā. |
| **Ieteikums** | Nekad nelikt e-pastu / token admin lapās URL; publiskajā VIN palikt, bet ne sensitīviem laukiem. |

---

## 2. solis (PR #1733) - izlabojumi

| ID | Statuss | Kods / testi |
|----|---------|--------------|
| URL-001 | Izlabots | `?rez=` + `lib/admin-orders-list-url.ts`, `AdminOrdersTable.tsx` |
| URL-002 | Izlabots | `?ielase=` raksta ar `router.replace` |
| URL-003 | Izlabots | `AdminOrdersViewSwitch`, mobile čips saglabā `q`/`sort` |
| URL-004 | Izlabots | `sessionStorage` + `resolveAdminOrdersListReturnHref`, `OrderDetailWorkspace.tsx` |
| URL-005 | Atlikts | Ritināšana - **lēmums Claude/Nils** (`it.todo`) |
| URL-006 | Izlabots | `middleware.ts` `x-admin-intended-path` ar query, `sanitizeAdminIntendedPath` |
| URL-010 | Izlabots | `parseAuctionArchiveListFilter` dashboard SSR |
| URL-011 | Izlabots | `LoginEmailQueryCleanup` noņem `?email=` |
| URL-013 | Daļēji | `Suspense` ap `AdminOrdersTable`, `AutoparksV2Cabinet` |
| URL-015 | Izlabots | Deep link `?listing=` ievieš `replaceState` + `pushState` |
| URL-016 | Atlikts | Cilnes / meklētājs - **lēmums Claude/Nils** |
| URL-017 | Atlikts | Loģistikas skats - **lēmums Claude/Nils** |
| URL-020 | Izlabots | `parseListingPeekSearchQuery` (200 zīmes), `parseListingPeekTab` |

`URL_STATE_KNOWN_DEBT_COUNT = 3` (tikai URL-005, URL-016, URL-017).

Testi: `lib/admin-orders-list-url.test.ts`, `lib/listing-peek-page-query.test.ts`, `lib/admin-orders-page-query.test.ts`, `lib/middleware-admin-gate.test.ts`.

---

## Nākamie soļi (ārpus šī PR)

1. URL-005: scroll atjaunošanas paraugs PRO sarakstam (pēc Nila lēmuma).
2. URL-016 / URL-017: IRISS prefs pārcelšana URL (pēc Nila lēmuma).
3. URL-019: pavadzīmju modāļi URL (zemāka prioritāte).
4. Katram jaunam labojumam - uzvedības tests (`lib/`), ne `toContain` avota tekstā.

## Nav apgūts šajā auditā

- B2B partneru konts (`/partneriem/*`) pilns URL audits.
- PDF / report viewer iekšējie stāvokļi.
- Reāls pārlūka manuālais tests (pēc projekta noteikumiem aizliegts šajā sesijā bez skaidra lūguma).