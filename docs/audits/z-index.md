# Z-index un slāņu (stacking) audits

Datums: 2026-12-04. Apjoms: PROVIN publiskā daļa, PRO admin (`/admin`), IRISS admin, B2B (`/partneriem`, demo, embed). PDF ģenerācija un `public/vendor` nav UI labojumu mērķis. Šajā solī kods nav labots.

## Kopsavilkums

- Vienota slāņu skala eksistē **tikai** mobilajam admin iOS maketam (`--am-z-content` … `--am-z-sheet` `app/admin/admin-mobile.css`, `app/admin/admin-iriss-theme.css`). Pārējā kodbāzē lielākā daļa virsoņu ir ad hoc `z-[N]` vai atsevišķi CSS skaitļi.
- Kritiskākie parādi: **IRISS izvēlnes portāls `z-200`** var būt **virs** daudziem modāļiem (`z-[80]`–`z-[130]`); **PRO pasūtījuma/redaktora cilnes** ir `position: sticky` (Nila likums admin galvenei un editor tabs: nav sticky).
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
| ZIX-002 | `components/admin/*.tsx` (vairāki) | `z-[50]`–`z-[200]` | Nav kopīga `lib/z-index.ts` vai Tailwind theme `zIndex` | Jauni overlayi sadarbojas nejauši | lēmums Claude |
| ZIX-003 | `components/promo/black-friday-b.module.css:400` | `z-index: 1000` | BF pilnekrāna logs izlaiž publisko skalu | Virs cookie (`100`); grūti pārspēt bez jauna max | lēmums Claude |
| ZIX-004 | `components/promo/black-friday-b.module.css:333` | `z-index: 95` | BF mobilā kapsula starp WA/joslu (`90`) un cookie (`100`) | Bez `:has(.provin-order-bar)` konflikts ar apakšējo joslu | droši (ir `:has` slēpšana) |
| ZIX-005 | `components/CookieConsent.tsx:169` | `z-[100]` | Cookie panelis virs izvēlnes (`55`) un joslas (`90`) | Mobilā apakšā kreisajā stūrī var pārklāties ar `provin-order-bar` centru | lēmums Nils |
| ZIX-006 | `app/globals.css:583-586` | `z-index: 48` fixed | Hero «PASŪTĪT» viewport pin | Zem header `60`, virs parasta satura | droši |
| ZIX-007 | `components/HeaderClient.tsx:196` + `app/globals.css:1923-1926` | hdr `z-[60]`, panelis `55` | Izvēlne portālā ar zemāku z nekā header kaste | Header josla paliek virs panela; iespējams apzināti (hamburger) | lēmums Nils |
| ZIX-008 | `components/admin/IrissPasutijumiStatusMenu.tsx:4` + `iriss-admin.css:589-590` | `z-[200]` | IRISS overflow/status izvēlne portālā | **Var būt virs** modāļiem `z-[80]`–`z-[130]` (redaktors, piedāvājums) | lēmums Claude |
| ZIX-009 | `components/admin/IrissUnsavedChangesGuard.tsx:109` | `z-[200]` | Guard dialogs | Atbilst portāla izvēlnes līmenim; race ja abi atvērti | lēmums Claude |
| ZIX-010 | `components/admin/OrderDetailWorkspace.tsx:6040,6455,7395` | `z-50`, `z-[95]`, `z-[100]` | Vairāki modāļu līmeņi vienā workspace | Daļa dialogu var palikt zem citiem | lēmums Claude |
| ZIX-011 | `components/admin/AdminResponsiveModal.tsx:21` | noklusējums `z-50` | PRO modāļi bieži `z-50` / `z-[80]` | Mazāks par IRISS `z-[120]` un portālu `200` | lēmums Claude |
| ZIX-012 | `components/admin/AdminBodyPortal.tsx:55` | `z-30` scrim | Saraksta sheet fons zem tab bar (`30`) | Sheets un scrim uz vienā līmenī ar C kapsulu | lēmums Claude |
| ZIX-013 | `app/admin/admin-motion.css:259-289` | sheet `50` | Oficiālais admin sheet slānis | `AdminMobileSheet` `zIndex` prop pārraksta inline | droši |
| ZIX-014 | `components/admin/OrderDetailWorkspace.tsx:7736` | `sticky top-0 z-30` | **Editor/step cilnes** desktop (`max-md:hidden` nav sticky mobilā) | Nila likums: editor tabs nedrīkst būt sticky | lēmums Nils |
| ZIX-015 | `components/admin/ConsultationDetailWorkspace.tsx:657` | `sticky top-0 z-30` | Konsultācijas cilnes sticky (arī desktop) | Tas pats kā ZIX-014 | lēmums Nils |
| ZIX-016 | `components/admin/AdminOrderProgressNav.tsx:60,109` | `sticky` `z-10`/`z-20` | Sānu/progress un mobilās cilnes sticky | Editor navigācija lipīga | lēmums Nils |
| ZIX-017 | `components/admin/AdminCollapsibleShell.tsx:197,223` | `max-md:sticky top-0 z-10` | Fullscreen bloku galvenes lipīgas telefonā | Admin «augšējā panelis» uzvedība mobile fullscreen | lēmums Nils |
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
| ZIX-035 | `components/admin/AdminGlobalSearch.tsx:222` | `z-[130]` | Globālā meklēšana virs daudziem modāļiem | Atvērta meklēšana var pārklāt `z-[80]` dialogus | lēmums Claude |

## Secinājumi nākamajam solim

1. Izstrādāt `lib/z-index.ts` (vai paplašināt `--am-z-*` uz visu admin) un pakāpeniski aizvietot `z-[N]`.
2. Vienot IRISS portāla izvēlni ar modāļu griestiem: vai nu modāļi vienmēr > 200, vai izvēlne < modāļa, kad modālis atvērts.
3. Noņemt / pārveidot **sticky** editor/step navigāciju (ZIX-014–017) pēc Nila apstiprinājuma.
4. Pārskatīt cookie vs apakšējā josla mobilajā (ZIX-005) un header vs menu (ZIX-007).
5. BF `1000` (ZIX-003) iekļaut kopējā skalā vai ierobežot akcijas laikā.

## Inventāra piezīme

Pilnā `rg` izvade (CSS `z-index`, Tailwind `z-*`, `position: fixed|sticky`) aptver **300+** rindas app/komponentēs (bez `j34/mockup`, bez `public/vendor`). Lokālie `z-1` dekorācijai šajā tabulā nav uzskaitīti atsevišķi.