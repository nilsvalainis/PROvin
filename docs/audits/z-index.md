# Z-index un slāņu (stacking) audits

Datums: 2026-12-04. Apjoms: PROVIN publiskā daļa, PRO admin (`/admin`), IRISS admin, B2B (`/partneriem`, demo, embed). PDF ģenerācija un `public/vendor` nav UI labojumu mērķis.

**2. solis (2026-12-04):** `lib/z-index.ts` + admin/IRISS modāļu migrācija; portāla izvēlne `70` un global search `79` zem modāļa `80`; noņemts sticky editor/step navigācijai (ZIX-014–016).

## Kopsavilkums

- Kanons: `lib/z-index.ts` (`Z_INDEX`, `Z_INDEX_TW`, invariantu helperi). Lielākā daļa admin/IRISS `fixed` overlay ir migrēti uz `Z_INDEX_TW.*`.
- Mobilajam admin joprojām ir CSS `--am-z-*` (`app/admin/admin-mobile.css`); saite ar `lib/z-index.ts` vēl atvērta (ZIX-001).
- Portāla izvēlne **70** (agrāk 200), global search **79** (agrāk 130); modāļu grīda **80+**. Guard dialogs paliek **200**.
- Nila likums: noņemts `sticky` `OrderDetailWorkspace` cilnēm, `ConsultationDetailWorkspace`, `AdminOrderProgressNav`. `AdminCollapsibleShell` fullscreen **nav** mainīts (bloka galvene, nav editor tabs) - ZIX-017.
- Patvaļīgi lieli skaitļi: BF modālis `1000`, drukas/PDF `2147483000` / `2147483647`, userscript `2147483647` (ārpus Next app).
- Publiski fiksētie slāņi: header `relative z-[60]`, izvēlne portālā `z-55`, apakšējā josla / WA `z-90`, cookie `z-[100]`. `body.provin-menu-open` paslēpj cookie un apakšējo joslu.
- Stacking context: `HeaderClient` `isolate`; daudz `backdrop-filter` uz `fixed` elementiem; `AdminAnchoredSheet` / `AdminBodyPortal` dokumentēti kā workaround pret WebKit.

## Mērķa skala (reference nākamajam solim)

| Slānis | Orientieris | Faktiski (fragmenti) |
| --- | ---: | --- |
| Saturs / dekorācija | 0–10 | daudz `z-1` lokāli |
| Header (in-flow) | 20–40 | `provin-hdr` `z-[60]` |
| Tab bar / C kapsula (admin mobile) | 30 | `--am-z-tab`, dock `z-[30]` |
| Dropdown / popover | 40–70 | `z-40`–`z-50`, header valoda `70` |
| Apakšējā josla / WA / toast | 80–95 | `globals` `90`, BF kapsula `95` |
| Pilnekrāna panelis / lightbox | 80–100 | lightbox `80`, cookie `100` |
| Modālis / bottom sheet | 100–150 | PRO `50`–`100`, IRISS līdz `140` |
| Portāla izvēlne / guard | 200+ | `iriss-ov-menu-portal` `200` |

## Atradumi

| ID | Fails:rinda | Vērtība | Problēma | Risks | Statuss |
| --- | --- | --- | --- | --- | --- |
| ZIX-001 | `app/admin/admin-mobile.css:111-115` | `--am-z-top` 20 … `--am-z-sheet` 50 | Tokeni definēti, bet lielākā daļa admin modāļu tos neizmanto | Grūti uzturēt secību starp komandām | lēmums Claude |
| ZIX-002 | `lib/z-index.ts` + admin/IRISS overlay | skala | Kopīgs kanons; atlikuši inline `z-50` dropdowni | Pārbaudīt jaunus overlay | daļēji (2. solis) |
| ZIX-003 | `components/promo/black-friday-b.module.css:400` | `z-index: 1000` | BF pilnekrāna logs izlaiž publisko skalu | Virs cookie (`100`); grūti pārspēt bez jauna max | lēmums Claude |
| ZIX-004 | `components/promo/black-friday-b.module.css:333` | `z-index: 95` | BF mobilā kapsula starp WA/joslu (`90`) un cookie (`100`) | Bez `:has(.provin-order-bar)` konflikts ar apakšējo joslu | droši (ir `:has` slēpšana) |
| ZIX-005 | `components/CookieConsent.tsx:169` | `z-[100]` | Cookie panelis virs izvēlnes (`55`) un joslas (`90`) | Mobilā apakšā kreisajā stūrī var pārklāties ar `provin-order-bar` centru | lēmums Nils |
| ZIX-006 | `app/globals.css:583-586` | `z-index: 48` fixed | Hero «PASŪTĪT» viewport pin | Zem header `60`, virs parasta satura | droši |
| ZIX-007 | `components/HeaderClient.tsx:196` + `app/globals.css:1923-1926` | hdr `z-[60]`, panelis `55` | Izvēlne portālā ar zemāku z nekā header kaste | Header josla paliek virs panela; iespējams apzināti (hamburger) | lēmums Nils |
| ZIX-008 | `lib/z-index.ts` `menuPortal: 70` | `70` | Portāla izvēlne zem modāļa | Vairs nav virs `80+` modāļiem | **labots (2. solis)** |
| ZIX-009 | `IrissUnsavedChangesGuard` | `modalGuard: 200` | Guard virs modāļiem; izvēlne atsevišķi `70` | Race samazināts | **labots (2. solis)** |
| ZIX-010 | `OrderDetailWorkspace.tsx` | `80` / `95` / `100` | Vairāki modāļu līmeņi vienā workspace | Daļa dialogu var palikt zem citiem | lēmums Claude |
| ZIX-011 | `AdminResponsiveModal` | `Z_INDEX_TW.modal` (`80`) | Noklusējums saskaņots ar modāļu grīdu | Agrāk `z-50` | **labots (2. solis)** |
| ZIX-012 | `components/admin/AdminBodyPortal.tsx:55` | `z-30` scrim | Saraksta sheet fons zem tab bar (`30`) | Sheets un scrim uz vienā līmenī ar C kapsulu | lēmums Claude |
| ZIX-013 | `app/admin/admin-motion.css:259-289` | sheet `50` | Oficiālais admin sheet slānis | `AdminMobileSheet` `zIndex` prop pārraksta inline | droši |
| ZIX-014 | `OrderDetailWorkspace.tsx` | nav sticky | Editor/step cilnes desktop | Nila likums | **labots (2. solis)** |
| ZIX-015 | `ConsultationDetailWorkspace.tsx` | nav sticky | Konsultācijas cilnes | Nila likums | **labots (2. solis)** |
| ZIX-016 | `AdminOrderProgressNav.tsx` | nav sticky | Progress / mobilā josla | Nila likums | **labots (2. solis)** |
| ZIX-017 | `AdminCollapsibleShell.tsx:197,223` | `max-md:sticky top-0 z-10` | Fullscreen **bloka** galvene (nav editor tabs) | Atšķiras no topbar/cilnēm; paliek | lēmums Nils |
| ZIX-018 | `app/admin/admin-mobile.css:366-371` | `.am-topbar-sticky` | CSS klase eksistē (`position: sticky`) | TSX to **nelieto** (`admin-mobile-audit.test.ts`); atlikums / regressijas risks | droši (šobrīd neaktīvs) |
| ZIX-019 | `components/admin/mobile/AdminMobileChrome.tsx:57,98` | `am-topbar` (nav sticky) | Mobilā galvene in-flow | Atbilst Nila likumam | droši |
| ZIX-020 | `components/admin/IrissWaybillMobileForm.tsx:704,588` | `z-20` vs `z-[60]` | Dažādi dialogi vienā formā | Vieglāks dialogs zem smagāka modāļa | lēmums Claude |
| ZIX-021 | `components/admin/AdminOrdersListFlash.tsx:21` + `AdminBgJobsBanner.tsx:114` | `z-[90]` | Admin flash / bg jobs | Zem tipiskā modāļa `100+`; zem IRISS portāla `200` | droši |
| ZIX-022 | `components/admin/IrissPasutijumiListClient.tsx:869,878` | toast `z-[70]`, modālis `z-[110]` | IRISS saraksts | Toast zem modāļa | droši |
| ZIX-023 | `components/home/SampleReportLightbox.tsx:59` + `AdminPhotoLightbox.tsx:196` | `z-[80]` / `z-[160]` | Lightbox līmeņi atšķiras publiski vs admin | Nav vienots «galerijas» slānis | lēmums Claude |
| ZIX-024 | `components/b2b/B2bPartnerDialog.tsx:47` | `z-[80]` | B2B modālis | Saskan ar citiem `80` | droši |
| ZIX-025 | `app/admin/iriss/autoparks-v2/autoparks-v2.css:2348` | `2147483647` (@media print) | Drukas layout `fixed` | Tikai print; nav interaktīvā UI | droši |
| ZIX-026 | `app/admin/iriss/autoparks-v2/autoparks-v2.css:4777` | `2147483000` | Dialoga/watermark klase ap2 | Augsts skaitlis kā PDF watermark paraugs | lēmums Claude |
| ZIX-027 | `lib/pdf-izvilkums.ts:71` | `2147483000` | PDF watermark `position:fixed` | Drukas konteksts, ne lapas UI | droši |
| ZIX-028 | `public/userscripts/provin-vin-autofill.user.js` (vairākas) | `2147483647` | Ārējā lapas userscript UI | Ārpus PROVIN DOM stacking; dokumentācijai | droši |
| ZIX-029 | `components/admin/mobile/order-sources-glass.css` (komentārs) | backdrop-filter | Konteineriem apzināti nav `backdrop-filter` | Salauž `position:fixed` WebKit | droši (zināts workaround) |
| ZIX-030 | `components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx:567` (komentārs) | portāls uz `body` | DragOverlay fix stacking | Dokumentēts paraugs | droši |
| ZIX-031 | `components/admin/AdminSidebar.tsx:473` | `sticky top-0` desktop | Sānu josla | Nav augšējā admin topbar sticky; atšķirīgs no editor tabs | droši |
| ZIX-032 | `app/globals.css:2031-2032` | visibility hidden | Cookie un josla paslēptas, kad atvērta mobilā izvēlne | Samazina ZIX-005 konfliktu izvēlnes laikā | droši |
| ZIX-033 | `lib/public-header-static.test.ts` (uzvedība) | header in-flow | Publiskā galvene nav `sticky`/`fixed` | Atbilst produkta noteikumam | droši |
| ZIX-034 | `components/iriss-offer-public/IrissOfferPublicGallery.tsx:511` | `z-[160]` | Piedāvājuma publiska galerija | Augstāk par tipisko publisko `80` | lēmums Claude |
| ZIX-035 | `AdminGlobalSearch.tsx` | `globalSearch: 79` | Meklēšana zem modāļa `80` | Konflikts ar atvērtiem dialogiem novērsts | **labots (2. solis)** |

## Secinājumi nākamajam solim

1. Saistīt `--am-z-*` ar `lib/z-index.ts` (ZIX-001).
2. Pārņemt atlikušos inline `z-50` dropdownus un B2B uz skalu (ZIX-002).
3. Vienot modāļu līmeņus vienā workspace (ZIX-010) un waybill `z-20` (ZIX-020).
4. Pārskatīt cookie vs apakšējā josla mobilajā (ZIX-005) un header vs menu (ZIX-007).
5. BF `1000` (ZIX-003) iekļaut kopējā skalā vai ierobežot akcijas laikā.
6. `AdminCollapsibleShell` fullscreen sticky (ZIX-017) - Nila lēmums, vai atšķirt no editor tabs.

## Inventāra piezīme

Pilnā `rg` izvade (CSS `z-index`, Tailwind `z-*`, `position: fixed|sticky`) aptver **300+** rindas app/komponentēs (bez `j34/mockup`, bez `public/vendor`). Lokālie `z-1` dekorācijai šajā tabulā nav uzskaitīti atsevišķi.