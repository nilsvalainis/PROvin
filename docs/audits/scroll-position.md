# Ritināšanas pozīcija un navigācijas atgriešanās

**Datums:** 2026-12-04. **Solis 1:** audits. **Solis 2 (PR #1765):** PRO un IRISS pasūtījumu sarakstu scroll atjaunošana (`lib/list-scroll-restore.ts`, `sessionStorage`); publiskie enkuri `.provin-hash-scroll-margin`. **Nav merge/deploy** šajā uzdevumā.

**Apjoms:** PRO admin (`/admin/dashboard`, pasūtījumu detaļas), IRISS admin (pasūtījumi, Autoparks, sludinājumi, pavadzīmes, izsoļu arhīvs, loģistika), B2B (`/partneriem`, `b2b-demo`), publiskā vietne (`app/[locale]/`). Desktop un mobilais (t.sk. iOS Safari dokumenta ritinājums).

**Metode:** statiska koda pārbaude (scroll konteineri, `router.replace`/`push`, `history`, `localStorage`/`sessionStorage`, infinite scroll, modāļi). Nav Playwright / iOS Safari manuālā testa šajā solī (repo noteikums).

**Saistītie auditi (nedublēt):**

- **URL stāvoklis un Atpakaļ:** `docs/audits/url-state.md` (atvērts PR [#1733](https://github.com/nilsvalainis/PROvin/pull/1733)) - query parametri, `?listing=` history, `sessionStorage` plāns PRO sarakstam (**URL-005**, **URL-016**, **URL-017**).
- **Admin modāļu scroll lock:** `lib/admin-scroll-lock.ts` ( `#admin-main-scroll` + `html`, skaitītājs, `scrollTop` atjaunošana).
- **Publiskā overflow lock / scrollbar platums (CLS):** `lib/body-scroll-lock.ts` atvērtā PR [#1756](https://github.com/nilsvalainis/PROvin/pull/1756) - cits mehānisms nekā admin; šeit tikai atsauce, ja modāļa aizvēršanā parādās pozīcijas/CLS mijiedarbība.
- **Mobilais admin ritinājums:** `app/admin/admin-ios-theme.css`, `lib/admin-mobile-shell.test.ts` - telefonā ritina **dokuments**, ne `#admin-main-scroll`.

`SCROLL_POSITION_KNOWN_DEBT_COUNT`: **12** (tikai rindas ar statusu **lēmums Claude/Nils**).

---

## Kopsavilkums

| Joma | Galvenais risks |
| --- | --- |
| PRO pasūtījumi | Nav apzinātas saraksta `scrollY` saglabāšanas; filtri daļēji ārpus URL (#1733 labo daļu) |
| IRISS pasūtījumi | `listLimit` (infinite scroll) un meklēšana tikai atmiņā; atpakaļ bieži augšā |
| Autoparks | Visi saraksta filtri `useState`; detaļa -> saraksts zaudē kontekstu |
| Sludinājumi | Desktop iekšējais ritinātājs + lappuse; `router.refresh` pēc darbībām |
| Pavadzīmes | `useWaybillPageOpenAtTop` + skats bez URL; `?wb=` tikai fokuss, ne saraksta pozīcija |
| B2B | Demo un partnera arhīvs: filtri/lapa nav saistīti ar URL vai scroll kešu |
| Publiskā | Lenis (desktop) + Next maršrutu maiņa; enkuri ar `scroll-mt` pret peldošām joslām |
| Kopīgi | `router.refresh()` (PTR, saglabāšana) var atsvaidzināt lapu bez scroll atjaunošanas |

---

## Pozitīvie paraugi (nav parāds)

| ID | Fails:rinda | Ekrāns | Komentārs | Statuss |
| --- | --- | --- | --- | --- |
| SCR-OK-01 | `lib/admin-scroll-lock.ts:51-76` | Admin modāļi / sheet | Pirms lock saglabā `html` un `#admin-main-scroll` `scrollTop`; pēc pēdējā overlay atjauno. | droši |
| SCR-OK-02 | `components/admin/IrissSludinajumiListClient.tsx:530-566` | IRISS sludinājumi | `?listing=` + `pushState` / `popstate`: pārlūka Atpakaļ aizver paneli, saraksts paliek route. Papildināts #1733. | droši |
| SCR-OK-03 | `components/admin/AdminOrdersTable.tsx:578-588` u.c. | PRO / sludinājumi filtri URL | `router.replace(..., { scroll: false })` filtru maiņai neritina uz augšu. | droši |
| SCR-OK-04 | `components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx:79` | Autoparks kabinets | Cilne `?t=` ar `{ scroll: false }`. | droši |
| SCR-OK-05 | `components/admin/useWaybillPageOpenAtTop.ts:15-27` | Pavadzīmes saraksts | Apzināti atver augšā (izņemot `?wb=`), `scrollRestoration = manual` - pareizi jaunai ielādei, sk. SCR-006. | droši |
| SCR-OK-06 | `components/admin/IrissPavadzimesListClient.tsx:130-135` | Pavadzīmes `?wb=` | `scrollIntoView` konkrētai rindai. | droši |
| SCR-OK-07 | `components/home/HomeReloadScrollToTop.tsx:60-81` | Publiskā F5 | Pēc pilnas pārlādes atceļ pārlūka `scrollY` mantojumu (izņemot dziļus enkurus). | droši |
| SCR-OK-08 | `components/home/FreeEvalHashLink.tsx:16-47` | Publiskā hash | Izmanto `scroll-margin-top` / Lenis ar header offset. | droši |
| SCR-OK-09 | `lib/iriss-pasutijumi-status-filter.ts:66-73` | IRISS pasūtījumi | Posmu filtrs `localStorage` (pārdzīvo refresu, ne maršrutu). | droši |
| SCR-OK-10 | `app/admin/iriss/pasutijumi/[id]/page.tsx:52` | IRISS istaba ieeja | `?room=search` iestata sākotnējo cilni (tikai ieeja, sk. SCR-004). | droši |
| SCR-OK-11 | `components/admin/AdminDealerSendDialog.tsx:277` u.c. | PRO modāļi | Saturs atveras ar `scrollTop = 0` logā (apzināti). | droši |
| SCR-OK-12 | `components/admin/IrissPasutijumiListClient.tsx:424-426` | IRISS pasūtījumi | Filtra/meklēšanas maiņa reset `listLimit` (apzināti uz augšu). | droši |
| SCR-OK-13 | `lib/list-scroll-restore.ts`; `hooks/useAdminListScrollRestore.ts` | PRO + IRISS pasūtījumu saraksti | Pirms detaļas saglabā `scrollY` / `#admin-main-scroll` / `listLimit`; atjauno tikai `back_forward`. Jauna ienākšana - augšā. URL filtri nemainīti (#1733). | droši |
| SCR-OK-14 | `app/globals.css` `.provin-hash-scroll-margin`; `Footer.tsx` u.c. | Publiskā hash | `scroll-margin-top` no `--provin-hdr-h`; mobilajā arī apakšējā josla. | droši |

---

## Atsauces (citi audit / PR)

### SCR-REF-01 · URL-005 PRO scroll (#1733)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `docs/audits/url-state.md` URL-005; `components/admin/AdminOrdersTable.tsx` |
| **Ekrāns** | PRO pasūtījumi -> detaļa -> Atpakaļ |
| **Problēma** | URL audits (#1733) vēl sedz filtru query / `?rez=` u.c. Scroll pozīcija (2. solis #1765) ir atsevišķs `sessionStorage` helpers, ne URL filtru loģika. |
| **Risks** | Dubults darbs tikai, ja #1733 maina to pašu kešu atslēgu - izmantot atsevišķu prefiksu `provin-list-scroll:v1:`. |
| **Statuss** | droši (scroll); URL-005 joprojām #1733 |

### SCR-REF-02 · URL-016 / URL-017 (#1733)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `docs/audits/url-state.md` URL-016, URL-017 |
| **Ekrāns** | Sludinājumu cilnes / loģistika |
| **Problēma** | URL stāvokļa parāds krustojas ar scroll (filtri URL bez pozīcijas). |
| **Risks** | Tikai URL labojums neatjaunos `scrollY`. |
| **Statuss** | lēmums Claude/Nils |

### SCR-REF-03 · `lib/body-scroll-lock.ts` (#1756)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | PR #1756 `lib/body-scroll-lock.ts` (nav `main` vēl) |
| **Ekrāns** | Publiskā header / galerijas |
| **Problēma** | Overflow lock ar `paddingRight`; admin jau ir `admin-scroll-lock`. |
| **Risks** | Nākotnē sajaukt divus lock mehānismus vienā plūsmā. |
| **Statuss** | droši (atsauce; scroll atjaunošanu adminā jau dara SCR-OK-01) |

---

## Atklājumi (parāds)

Tabula: **Statuss** `droši` = apzināts vai drošs labojuma kandidāts bez produkta lēmuma; `lēmums Claude/Nils` = vajag vienotu paraugu vai iOS pārbaudi.

| ID | Fails:rinda | Ekrāns | Problēma | Risks | Statuss |
| --- | --- | --- | --- | --- | --- |
| SCR-001 | `AdminOrdersTable.tsx`; `useAdminListScrollRestore` | PRO pasūtījumi (desktop + mobilais) | **Labots 2. solī:** `sessionStorage` pēc route atslēgas; Atpakaļ atjauno `scrollY`. Krāsa/ielase URL joprojām #1733. | - | droši |
| SCR-002 | `IrissPasutijumiListClient.tsx`; `list-scroll-restore` | IRISS pasūtījumi | **Labots 2. solī:** Atpakaļ atjauno `scrollY` un `listLimit`. Meklēšana URL nav (SCR-003). | - | droši |
| SCR-003 | `IrissPasutijumiListClient.tsx` 197 | IRISS pasūtījumi | Meklēšanas `searchQuery` nav URL ne `sessionStorage`. | Atpakaļ no kartītes meklēšana pazūd. | lēmums Claude/Nils |
| SCR-004 | `IrissOrderRoom.tsx` 1018; `pasutijumi/[id]/page.tsx` 52 | IRISS pasūtījuma istaba | Cilne `useState`; URL tikai `?room=search` sākumā. Pāreja Meklētājs -> Pārskats -> Atpakaļ uz sarakstu neatjauno iekšējo scroll. | Zaudēts konteksts un scroll istabā. | lēmums Claude/Nils |
| SCR-005 | `AutoparksV2List.tsx` 65-72, 262 | IRISS Autoparks | `owner`, `status`, `query`, `sort`, `inTradeOnly` tikai state. Link uz kabinetu, Atpakaļ - filtri un scroll nav. | Garš saraksts jāatrod no jauna. | lēmums Claude/Nils |
| SCR-006 | `useWaybillPageOpenAtTop.ts` 20-23; `IrissPavadzimesListClient.tsx` 225 | Pavadzīmes | Katrā mount `scrollTo(0,0)` uz dokumenta un `#admin-main-scroll` (ja nav `?wb=`). Skats `view` (`current`/`archive`/…) nav URL. | Atgriežoties no citas admin lapas vai pēc refresh - vienmēr augša, pat ja operators bija apakšā pie formas. | lēmums Claude/Nils |
| SCR-007 | `IrissListingVirtualList.tsx` 42-59, 164-167 | Sludinājumi (desktop) | Atsevišķs `overflow-y-auto` konteineris; `page`/`win` state. Nav saites ar maršrutu vai history. | Atpakaļ no cita maršruta - iekšējais scroll un lappuse pazūd. | lēmums Claude/Nils |
| SCR-008 | `IrissSludinajumiListClient.tsx` 498, 828, 1492; `IrissListingVirtualList.tsx` 56-58 | Sludinājumi | `router.refresh()` pēc darbībām; `listSig` effect reset mobilā `mobileLimit` / desktop `page`. | Pēc saglabāšanas/nolasīšanas saraksts var uzlekt augšā un zaudēt ielādētās porcijas. | lēmums Claude/Nils |
| SCR-009 | `AdminShellMainWithMobilePull.tsx` 57-69 | Admin LIST (mobilais) | PTR izsauc `router.refresh()` no augšas. | Atsvaidzinājums bez saglabātas `scrollY`. | lēmums Claude/Nils |
| SCR-010 | `B2bDemoOrdersClient.tsx` 65-73, 118-125 | B2B demo pasūtījumi | Statuss un lapa `useState`; `load()` aizvieto visu lapu. | Atpakaļ no detaļas (ja būs) zaudē filtru un scroll. | lēmums Claude/Nils |
| SCR-011 | `B2bPartnerArchive.tsx` 123-149 | B2B partnera arhīvs | Meklēšanas lauki `useState` (`PartnerArchiveSearch`). | Garā tabula - scroll un filtri pazūd pēc navigācijas. | lēmums Claude/Nils |
| SCR-012 | `AdminAuctionArchiveClient.tsx` 53-72; `AdminAuctionArchiveView.tsx` 209 | Izsoļu arhīvs (admin) | Viena garā lapa; VIN no maršruta, bet nav pozīcijas atjaunošanas pēc iekšējās darbības. | Garš ritinājums uz «Izsoļu meklēšana» pazūd pēc `load()` / POST soļa. | lēmums Claude/Nils |
| SCR-013 | Next.js App Router (vispārīgi); `LenisProvider.tsx` 37-49 | Publiskā vietne | Jaunam maršrutam noklusējums - augšā; Lenis desktop var atšķirties no BF restore. | Lietotājs sagaida saglabātu pozīciju starp līdzīgām lapām. | lēmums Claude/Nils |
| SCR-014 | `app/globals.css` `.provin-hash-scroll-margin`; `Footer.tsx` u.c. | Publiskā hash / enkuri | **Labots 2. solī:** `scroll-margin-top` no `--provin-hdr-h`; mobilajā `scroll-margin-bottom` pret apakšējo joslu. | - | droši |
| SCR-015 | `IrissLogistikaClient.tsx` 183-201; URL audits URL-017 | IRISS loģistika | `car`/`view` query daļēji; skata scroll un kabineta overlay (`scroll-mt-3`) bez atjaunošanas. | Karte + saraksts - Atpakaļ no kabineta. | lēmums Claude/Nils |

---

## iOS Safari piezīmes (koda secinājumi)

1. Admin mobilajā ritināšana ir **uz `window`/dokumenta** (`admin-ios-theme.css`), tāpēc scroll saglabāšanai jāsūta `window.scrollY`, ne tikai `#admin-main-scroll` (desktop lock jau saglabā abus - SCR-OK-01).
2. `useAdminScrollLockBlurOnClose` (`admin-scroll-lock.ts:98-108`) noņem fokusu pirms unlock - dokumentēts iOS tastatūras nobīdes risinājums; pozīcijas atjaunošana notiek pēc tam.
3. BF cache + App Router soft navigācija: **nav** vienota app-wide `experimental.scrollRestoration` konfigurācija - paļauties uz pārlūku nedrīkst.

---

## Nākamie soļi (ne šis PR)

1. [#1733](https://github.com/nilsvalainis/PROvin/pull/1733): URL filtri PRO / loģistika (ne sajaukt ar `provin-list-scroll:v1:`).
2. SCR-003..013, SCR-015 un atlikušie `it.todo` (B2B, Autoparks, sludinājumi u.c. - sk. tabulu).
3. iOS Safari manuāls checklist: pasūtījumi, sludinājumi drawer, Autoparks, pavadzīmes, B2B arhīvs, publiskā `/#biezi-jautajumi`.
4. Pēc [#1756](https://github.com/nilsvalainis/PROvin/pull/1756) sapludināt publisko `body-scroll-lock` ar scroll atjaunošanas prasībām (ja vajag).