# Izkārtojuma lēcieni (CLS audits)

**Datums:** 2026-12-04. **Solis 1:** tikai audits (bez koda labojumiem, bez izskata maiņas).

**Apjoms:** PROVIN publiskā vietne (`app/[locale]/`), B2B (`/partneriem`, `BusinessPartnerLinkPage`, Azvin demo), admin PRO + IRISS (t.sk. telefons), klienta saites (`/s`, `/p`, `/a`, piedāvājumi). PDF ģenerācijas kods nav mainīts.

**Metode:** statiska koda pārbaude (`next/image`, `<img>`, `iframe`, `fixed`/`sticky`, hidratācijas vārti, skeletoni, promo/cookie UI). Nav Lighthouse/CrUX mērījumu šajā solī; nav pārlūka manuālā testa (repo noteikums).

**Saistītie auditi (nedublēt):**

- Fontu swap un `font-display`: `docs/audits/fonts.md` (grāfi uz `RootHtml`, Inter self-host).
- Kustību pārejas (ne CLS, bet jank): `docs/audits/motion.md`.
- Mobilā izkārtojuma pārplūde un sticky galvenes: `docs/audits/mobile-layout.md`, `lib/admin-mobile-audit.test.ts`.

**Leģenda:**

| Tips | Nozīme |
| --- | --- |
| **droši** | Rezervējot vietu vai SSR placeholder, gala izskats lietotājam, kurš jau redz gala stāvokli, paliek identisks |
| **lēmums Claude/Nils** | Dizaina vai produkta izvēle; vietas rezervēšana maina tukšo/hidrātācijas kadrumu |

`LAYOUT_SHIFT_KNOWN_DEBT_COUNT`: **12** (CLS-001 .. CLS-012 ar **Status:** Atvērts).

---

## Kopsavilkums

| Joma | Galvenais risks |
| --- | --- |
| Publiskā + akcija | BF josla un akcijas cenas/omnibus parādās pēc `useEffect` (`nowMs`); hero kartīte pārslēdz izkārtojumu |
| Publiskā UI | Vertikālā ritjosla un `overflow: hidden` uz `body` bez `scrollbar-gutter` |
| Admin PRO | Hidrātācijas vārti summām; persistence veselības josla; route skeleton |
| Admin IRISS | VNC iframe augstuma lēciens; pārējie admin foto - konteineri fiksēti (sk. CLS-OK) |
| B2B / Business | Partnera logo platums līdz ielādei |
| Atsauces | FONT swap - fonts audits; toast/flash lielākoties `position: fixed` |

---

## Pozitīvie paraugi (nav CLS parāds)

| ID | Vieta | Komentārs |
| --- | --- | --- |
| CLS-OK-01 | `components/CookieConsent.tsx:168-259` | Sīkdatņu panelis `position: fixed`; nerok saturu. |
| CLS-OK-02 | `components/WhatsAppFab.tsx:111-158`, `app/globals.css:1752-1837` | Pasūtīšanas josla un FAB ir `fixed`; komentārs koda bāzē. |
| CLS-OK-03 | `components/HeaderClient.tsx:265-310`, `app/globals.css:1923-1944` | Mobilā izvēlne portālā, fullscreen overlay. |
| CLS-OK-04 | `components/admin/AdminOrdersListFlash.tsx:18-25` | Flash `fixed top-3`; nerok plūsmu. |
| CLS-OK-05 | `components/admin/IrissListingCardPhotoGallery.tsx:112-114` | Hero `aspect-[4/3]` / `sm:h-[200px]`; `IrissLazyImage` `fill` konteinerā. |
| CLS-OK-06 | `components/iriss-offer-public/IrissOfferPublicGallery.tsx:417-439` | `aspect-[16/10]` + thumb/full crossfade. |
| CLS-OK-07 | `components/IrissYoutubePreview.tsx:25-53` | `aspect-video` pirms un pēc iframe. |
| CLS-OK-08 | `components/admin/iriss-autoparks-v2/DocThumb.tsx` + `autoparks-v2.css:3094-3096` | Kartīte ar `aspect-ratio: 3/4`. |
| CLS-OK-09 | `components/admin/iriss-piedavajumi/PiedavajumiList.tsx` + `.pd-thumb` | 52x38px fiksēts rāmis. |
| CLS-OK-10 | Lielākā daļa `next/image` | `width`/`height` (piem. `BlogPostBody`, `Tp5DesktopFeatureIconRow`, `DzintarzemeOfferBrandLogo`). |

---

## Atsauces (cits audits)

### CLS-REF-01 · fontu swap

- **Status:** Atsauce (`docs/audits/fonts.md`)
- **Vieta:** `components/RootHtml.tsx`, `adjustFontFallback` + `display: swap`
- **Scenārijs:** Teksta platums/augstums mainās, kamēr Inter ielādējas.
- **Ieteikums:** Sekot FONT parādiem fonts auditā; CLS solī nekārtot dubultā.

### CLS-REF-02 · framer-motion hero

- **Status:** Atsauce (`docs/audits/motion.md`, MOT-001/MOT-002)
- **Vieta:** `Tp5DesktopFeatureIconRow.tsx`, `AzvinHero.tsx`
- **Piezīme:** Animācijas vairāk INP/jank nekā tipisks layout shift; PRM jau motion auditā.

---

## Atklājumi (parāds)

### CLS-001 · Black Friday augšējā josla

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/promo/BlackFridayPromo.tsx:95-98`, `app/[locale]/layout.tsx:111-113`, `components/promo/black-friday-b.module.css:149-188` |
| **Lapa** | Publiskā (visas `[locale]` lapas akcijas laikā) |
| **Scenārijs** | Statiska lapa: servera HTML bez joslas (`useBlackFridayBrandedPrice` -> `nowMs == null`). Pēc hidratācijas parādās `.top` ar `height: 60px` **document flow** (`position: relative`), tātad `Header` un `main` nobīdās uz leju. |
| **Risks** | Augsts CLS akcijas periodā, īpaši pirmajā apmeklējumā. |
| **Ieteikums** | Rezervēt slotu virs header (piem. `min-height: 60px` wrapper) vai servera placeholder ar tādu pašu augstumu, kad env ieslēdz BF (bez mainīt vizuālo gala stāvokli pēc pilnas ielādes). |
| **Klasifikācija** | **droši** |

### CLS-002 · Akcijas cenas un Omnibus pēc hidratācijas

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/promo/BlackFridayPromo.tsx:47-50,79-88`, `components/home/v6/HeroOrderCardV6.tsx:100-109,273-317`, `components/services/ServicesCatalog.tsx:61,202` |
| **Lapa** | Sākumlapa hero, `/cenas`, paketes |
| **Scenārijs** | `PromoPrice` / `PromoOmnibusLine` atgriež parasto cenu vai `null`, kamēr `nowMs` nav; pēc minūtes intervāla parādās pārsvītrojums, jaunā cena, ES Omnibus rinda. |
| **Risks** | Vidējs CLS hero kartītēs un cenu blokos. |
| **Ieteikums** | Min-height rindām ar omnibus; vai sinhronizēt akcijas stāvokli SSR (tikai rādīšanai, maksājums jau serverī). |
| **Klasifikācija** | **droši** (ja rezerve atbilst gala tipogrāfijai) |

### CLS-003 · Hero pasūtījuma kartītes izkārtojuma pārslēgšana

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/home/v6/HeroOrderCardV6.tsx:244-320` |
| **Lapa** | Sākumlapa `#home-hero` |
| **Scenārijs** | Kad `bfDealer` aktivizējas, kartīte pārslēdzas no «vienādas rindas» (`data-row="r1"`) uz BF izkārtojumu (lente, čipi, citi bloki). |
| **Risks** | Liels vertikāls un horizontāls lēciens akcijas sākumā. |
| **Ieteikums** | Vienot starting layout vai vienmēr rezervēt BF ekvivalento augstumu. |
| **Klasifikācija** | **lēmums Claude/Nils** (Nils 03.12 apzināti atjaunoja r1 ārpus BF) |

### CLS-004 · Black Friday countdown tukšs saturs

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/promo/BlackFridayB.tsx:92-118,155-156` |
| **Lapa** | BF augšējā josla, logs, kapsula |
| **Scenārijs** | `CountdownLine` / `CountdownCells` renderē `""` vai `null`, kamēr `useNowEverySecond` nav `nowMs`; pēc tam parādās teksts/šūnas. |
| **Risks** | Neliels horizontāls CLS joslā (cenu bloks var izkūst). |
| **Ieteikums** | Fiksēts `min-width` konteineris ar `0:00:00` placeholder vai `visibility: hidden` aizpildījums. |
| **Klasifikācija** | **droši** |

### CLS-005 · Scrollbar bez rezervētas vietas

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `app/globals.css:78-88`, admin `app/admin/admin.css` (nav atsevišķa `scrollbar-gutter`) |
| **Lapa** | Publiskā (desktop), admin |
| **Scenārijs** | Kad saturs pārsniedz viewport, parādās vertikālā ritjosla (~15-17px); platums tiek noņemts no satura, viss nobīdās pa kreisi. |
| **Risks** | Bieži CLS mērījumos; jo īpaši īsās lapās pie dinamiski pieaugoša satura. |
| **Ieteikums** | `html { scrollbar-gutter: stable; }` (pārbaudīt ar tumšo tēmu un admin gaišo). |
| **Klasifikācija** | **droši** (standarta prakse) |

### CLS-006 · Body scroll lock un ritjoslas pazušana

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/HeaderClient.tsx:175-183`, `components/promo/BlackFridayB.tsx:363`, `components/home/SampleReportLightbox.tsx:45` u.c. |
| **Lapa** | Publiskā |
| **Scenārijs** | Atvērt modāli/izvēlni -> `document.body.style.overflow = "hidden"`; vertikālā ritjosla pazūd -> saturs nobīdās pa labi (ja nav gutter). |
| **Risks** | Horizontāls lēciens modāļa atvēršanas brīdī. |
| **Ieteikums** | Kombinēt ar CLS-005; vai kompensēt `padding-right` (kā daudzi modāļu skripti). |
| **Klasifikācija** | **droši** |

### CLS-007 · ClientHydrationGate admin summās

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/admin/ClientHydrationGate.tsx:10-19`, `components/admin/AdminOrderDetailView.tsx:621-626` |
| **Lapa** | Admin PRO pasūtījuma detaļa |
| **Scenārijs** | Pirmais klients redz fallback `-`, pēc mount - formatētu EUR/datumu; kolonnas platums mainās. |
| **Risks** | Mazs/vidējs CLS blakus laukiem. |
| **Ieteikums** | `tabular-nums` + `min-width`, vai formatēt jau serverī ar tādu pašu locale. |
| **Klasifikācija** | **droši** |

### CLS-008 · Persistence veselības josla

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/admin/AdminPersistenceHealthBanner.tsx:52-88`, `components/admin/OrderDetailWorkspace.tsx:7651` |
| **Lapa** | Admin pasūtījuma workspace |
| **Scenārijs** | `loading` -> `null`; tad, ja Blob check neizdodas, parādās sarkana/amber `role="alert"` rinda **in-flow**. |
| **Risks** | Saturs zem joslas nobīdās uz leju. |
| **Ieteikums** | Min-height slot kamēr fetch; vai rādīt collapsed placeholder. |
| **Klasifikācija** | **droši** (tukšajā/green stāvoklī vizuāli nemainās) |

### CLS-009 · Admin route loading skeleton

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `app/admin/loading.tsx:9-18`, `app/admin/iriss/loading.tsx` |
| **Lapa** | Admin navigācija (RSC loading) |
| **Scenārijs** | Generiski 5x `h-16` blokiem; reālā lapa (tabulas, mobile chrome) bieži citā augstumā/struktūrā -> lēciens, kad loading aizvieto saturu. |
| **Risks** | CLS pie katras lēnās navigācijas (jau dokumentēts `docs/perf-audit.md` kontekstā). |
| **Ieteikums** | Tuvināt skeleton konkrētām lapām vai izmantot `admin-route-loading-bar` bez false struktūras. |
| **Klasifikācija** | **droši** (ar precīzāku skeleton), daļa - **lēmums Claude/Nils** ja skeleton vienkāršots apzināti |

### CLS-010 · IRISS sludinājumu VNC iframe augstums

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/admin/IrissListingsLoginPanel.tsx:185-195` |
| **Lapa** | Admin IRISS sludinājumu attālinātais pārlūks |
| **Scenārijs** | Gaidīšana `h-[min(36vh,320px)]`; kad `vncReady`, iframe `h-[min(62vh,640px)]`. |
| **Risks** | Modāļa iekšpusē liels vertikāls lēciens. |
| **Ieteikums** | Vienots augstums abos stāvokļos vai progress iekš fiksēta kadra. |
| **Klasifikācija** | **droši** |

### CLS-011 · Dīlera atmaksas e-pasta priekšskatījums

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/admin/AdminDealerRefundDialog.tsx:532-544` |
| **Lapa** | Admin PRO atmaksas dialogs |
| **Scenārijs** | Poga «Priekšskats» aizvieto ar `iframe h-[420px]`; iepriekšējais bloks ir zemāks. |
| **Risks** | Dialoga saturs aug, apakšējās pogas var lekt (ja nav atsevišķa scroll). |
| **Ieteikums** | Rezervēt `min-height: 420px` jau pogas stāvoklī. |
| **Klasifikācija** | **droši** |

### CLS-012 · B2B Business partnera logo bez izmēru

| Lauks | Vērtība |
| --- | --- |
| **Status** | Atvērts |
| **Fails:rinda** | `components/business-link/BusinessPartnerLinkPage.tsx:164-165` |
| **Lapa** | Business partnera saite (`/b/...`) |
| **Scenārijs** | `<img ... className="h-[22px] w-auto">` - augstums fiksēts, platums nezināms līdz ielādei; līdzās teksta rinda var mikro-nobīdīties. |
| **Risks** | Mazs CLS. |
| **Ieteikums** | Zināmi aspect ratio no uploadera vai `width`/`height` atribūti. |
| **Klasifikācija** | **droši** |

---

## Novērotie, bet bez atvērta parāda (konteksts)

### CLS-NOTE-01 · Sīkdatņu «Iestatījumi» izvēršana

- **Vieta:** `components/CookieConsent.tsx:206-230`
- **Piezīme:** Palielina **fixed** paneļa augstumu lietotāja darbībā; dokumenta plūsmu netraucē. Cookie jau dokumentēts MOB/perf kontekstā (390px hero CTA).

### CLS-NOTE-02 · Admin in-flow brīdinājumi (SLA, konflikti, PROVIN banneri)

- **Vieta:** `AdminAuditSlaOrderBanner`, `AdminWorkspaceRevisionConflictBanner`, `AdminProvinAlertBanners`
- **Piezīme:** Apzināta satura pieaugšana, kad parādās brīdinājums. CLS mērķis šeit konfliktē ar «redzamību uzreiz» - ja mainīt, vajag **lēmums Claude/Nils**.

### CLS-NOTE-03 · UnifiedMileageIframe fonts

- **Vieta:** `components/admin/UnifiedMileageIframe.tsx:20-34`
- **Piezīme:** Iframe iekšpusē Google Fonts (fonts audits FONT-006/007); ārējais konteiners ir `h-[min(480px,70vh)]` - ārējais CLS zems.

### CLS-NOTE-04 · BF kapsula un pasūtīšanas josla

- **Vieta:** `BlackFridayCapsuleB`, `black-friday-b.module.css:330-354`
- **Piezīme:** `position: fixed`; kapsula un `provin-order-bar` koordinēti ar `:has()` - nerok hero plūsmu.

### CLS-NOTE-05 · Mobilā izkārtojuma sticky/progress

- **Atsauce:** `docs/audits/mobile-layout.md` (MOB-001 u.c.) - lipīgas galvenes un docki jau mobilā auditā.

---

## Nākamais solis (ārpus šī PR)

1. Prioritāte: CLS-001, CLS-002, CLS-005/006 (publiskā), tad admin CLS-007..011.
2. Katram labojumam: Lighthouse CLS vai Speed Insights pēc deploy (publiskā jau ir analytics; admin - sk. `docs/perf-audit.md`).
3. Saskaņot CLS-003 ar BF/hero produkta komandu pirms kodola izkārtojuma maiņas.