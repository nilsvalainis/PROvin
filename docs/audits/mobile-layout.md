# Mobilā izkārtojuma statiskais audits (360-430 px)

**Datums:** 2025-12-04  
**Apjoms:** admin PROVIN + IRISS, publiskās lapas (bez PDF, bez runtime ekrānšāviņiem).  
**Metode:** koda pārbaude (Tailwind/CSS, inline stili). Nav produkta izskata izmaiņu.

## Nila admin principi (atsauce)

- Viena kompakta augšējā josla; apakšā tikai tab bar.
- Sekundārās darbības «⋯» izvēlnē.
- Statuss kā mazs neitrāls tags.
- **Galvene nedrīkst būt `position: sticky` / fiksēta admin telefonā.**

## Klasifikācija

| Tips | Nozīme |
|------|--------|
| **kļūda** | Pārplūde, nepieejams elements, iOS zoom (<16 px ievades), sticky galvene pret likumu, modālis ārpus viewport bez ritināšanas |
| **dizaina izvēle** | Maketa / UX izvēle; labojums prasa lēmumu (Claude/Nils caur Dizaineri) |

## Kopsavilkums

| | Skaits |
|---|--------|
| Kļūdas (sākotnēji) | 20 |
| Dizaina izvēles | 4 |
| **Kopā (MOB-001 … MOB-024)** | **24** |

**2. solis (PR #1734):** labotas **10** kļūdas - MOB-001, MOB-002, MOB-015 … MOB-022. Atlikušais parāds: **14** (`MOBILE_LAYOUT_KNOWN_DEBT_COUNT` - MOB-003, MOB-004 … MOB-014, MOB-023, MOB-024). Modāļu `dvh` kopīgās klases: `lib/mobile-viewport-height.ts`.

Daļa admin sarakstu jau ir ar `overflow-x-auto` un mobilām kartītēm (piem., `AdminOrdersTable`, `partneri/page.tsx`). `AdminMobileChrome` galvene izmanto `.am-topbar` bez `am-topbar-sticky` (saskaņā ar esošajiem testiem `lib/admin-mobile-audit.test.ts`).

---

## Atradumi

### MOB-001 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/ConsultationDetailWorkspace.tsx:656-658` |
| **Ekrāns** | Admin PRO konsultācijas pasūtījums (telefons) |
| **Problēma** | Soļu `<nav>` ir `sticky top-0 z-30` bez `max-md:hidden`. Admin telefonā augšējā josla kļūst lipīga, pret Nila likumu un atšķiras no pasūtījuma `am-topbar` (nav sticky). |
| **Ieteikums** | Telefonā noņemt sticky; soļus pārcelt uz horizontālu ritināmu vai segmentiem zem kompaktās galvenes, kā `OrderDetailWorkspace` (`md:hidden` / `AdminMobileSectionNav`). |

### MOB-002 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/AdminOrderProgressNav.tsx:108-110` |
| **Ekrāns** | Admin pasūtījums (ja tiek lietots `AdminOrderProgressNavStrip`, `<1280px`) |
| **Problēma** | Eksportētā josla `sticky top-0` ar `xl:hidden`. Ja komponente tiek pieslēgta, telefonā parādās otra lipīga augšējā josla. |
| **Ieteikums** | Noņemt sticky mobilajā breakpointā vai nelietot strip; vienot ar `AdminMobileSectionNav` / ritināmu bez piestiprināšanas. |

### MOB-003 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `app/admin/admin-mobile.css:366-371` |
| **Ekrāns** | Admin mobilā čaula (regresijas risks) |
| **Problēma** | Klase `.am-topbar-sticky { position: sticky; top: 0; }` joprojām definēta, lai gan Chrome komponentēs nav lietota. Viegli atkārtoti ieviest sticky galveni. |
| **Ieteikums** | Noņemt vai aizvietot ar komentāru/testu aizliegumu; temā drīkst paturēt tikai `data-stuck` stila atbalstu bez obligāta sticky. |

### MOB-004 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/OrderForm.tsx:23-24` |
| **Ekrāns** | Publiskā pasūtījuma forma (default/compact, <640 px) |
| **Problēma** | `inputDefault` izmanto `text-[15px]` un `min-h-11`; zem `sm` nav `text-[16px]`. Safari iOS fokusā tuvina lapu (<16 px). |
| **Ieteikums** | Mobilajā breakpointā visiem `input`/`textarea` vismaz `16px` (vai `text-base`), kā hero variantā `demo/page.module.css` `.field input`. |

### MOB-005 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/OrderForm.tsx:26,302` |
| **Ekrāns** | Publiskā forma, 1. solis (<640 px) |
| **Problēma** | VIN laukam pievienots `firstStepInfoTextSizeClass` (`text-[10.5px]`). Pat ar `min-h-11` fonta izmērs ir zem iOS sliekšņa. |
| **Ieteikums** | Atseviot uzlīmes/mazāku palīgtekstu no `<input>` font-size; ievadē vienmēr ≥16 px. |

### MOB-006 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `app/[locale]/demo/page.module.css:1005-1008` |
| **Ekrāns** | Demo / hero pasūtījums ar `.demo-mobile-narrow` |
| **Problēma** | `.field input` un `textarea` ar `font-size: 0.94rem` (~15 px) šaurajā mobilajā profilā. |
| **Ieteikums** | `.demo-mobile-narrow` ievadēm `font-size: 1rem` (16 px) vai lielāks. |

### MOB-007 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/AdminSavableTextField.tsx:96` |
| **Ekrāns** | Admin PRO avotu lauki / komentāri (telefons) |
| **Problēma** | Teksta lauki `text-[11px]`. Rediģēšana pasūtījumā telefonā izraisa iOS zoom. |
| **Ieteikums** | `max-md:text-base` vai `text-[16px]` ievadēm; blīvāks izkārtojums tikai lasīšanas režīmā. |

### MOB-008 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/AdminListingAnalysisSourceBlock.tsx:372` |
| **Ekrāns** | Admin sludinājuma analīze (dense) |
| **Problēma** | `dense` režīmā `<input className="... text-[10px]">`. |
| **Ieteikums** | Dense tikai desktop; mobilajā minimums 16 px vai read-only kopsavilkums. |

### MOB-009 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/mobile/AdminMobileChrome.tsx:670` |
| **Ekrāns** | Admin meklēšana (IRISS/PRO saraksti, telefons) |
| **Problēma** | `AdminMobileSearchField` ievade `text-[15px]`. |
| **Ieteikums** | `text-[16px]` / `text-base` visām admin mobilajām meklēšanas ievadēm. |

### MOB-010 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:252` |
| **Ekrāns** | IRISS loģistika, modālis «Nopirkts» |
| **Problēma** | VIN `<input className="... text-[12px]">` bez `font-mono` laušanas. |
| **Ieteikums** | `text-[16px]`, `break-all` vai `overflow-wrap:anywhere` garam VIN. |

### MOB-011 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx:77-78` |
| **Ekrāns** | IRISS loģistika, maršruta veidnes |
| **Problēma** | Teksta lauki `text-[13px]`, augstums `h-10`. |
| **Ieteikums** | Mobilajā `text-base` un min. 44 px augstums. |

### MOB-012 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/vin-scan-v4/AdminVinScanV4.tsx:69-71` |
| **Ekrāns** | Admin VIN SCAN v4 (telefons) |
| **Problēma** | Primārās/sekundārās pogas `h-[30px]`, `max-sm:h-9` (36 px) - zem 44 px skāriena mērķa (`.am-hit` netiek lietots). |
| **Ieteikums** | `min-h-11` vai `am-hit` uz šīm pogām mobilajā skatā. |

### MOB-013 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/IrissSludinajumiListClient.tsx:1191-1207` |
| **Ekrāns** | IRISS sludinājumi (datora rīkjosla; skata pārslēgs redzams arī šaurā logā, ja `md:block` rinda ietver to) |
| **Problēma** | Skata pogas `h-7 w-8` (~28×32 px). |
| **Ieteikums** | Telefonā slēpt rīkjoslu (jau ir `AdminMobileTopBar`) vai pogām min. 44×44 px; skatu pārvietot uz «⋯». |

### MOB-014 · kļūda

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/IrissWaybillSarunaOverlay.tsx:194` |
| **Ekrāns** | IRISS pavadzīmes saruna (telefons) |
| **Problēma** | Sūtīšanas poga `h-[30px] w-[30px]`. |
| **Ieteikums** | Min. 44×44 px ar vizuāli kompaktu ikonu. |

### MOB-015 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/vin-scan-v4/AdminVinScanV4.tsx:222-236` |
| **Ekrāns** | VIN SCAN v4, izvērsts nobraukuma widgets |
| **Problēma** | `<table>` bez `overflow-x-auto` apvalka; kolonnās `whitespace-nowrap` (datums, km, starpība). |
| **Ieteikums** | Apvalks `overflow-x-auto` vai mobilā kartīšu saraksts kā saīsinātajā skatā. |

### MOB-016 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/vin-scan-v4/AdminVinScanV4.tsx:759-760` |
| **Ekrāns** | VIN SCAN v4, liels odometrs |
| **Problēma** | `whitespace-nowrap text-[40px]` / `max-sm:text-[32px]` - garš formatēts km + «km» var pārplūst 360 px. |
| **Ieteikums** | `max-sm:whitespace-normal`, mazāks `text-*`, vai `tabular-nums` ar `min-w-0`/`truncate` tikai ozolkoka. |

### MOB-017 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/b2b/B2bPartnerArchive.tsx:266-267` |
| **Ekrāns** | B2B partnera arhīvs (`lg:hidden` saraksts) |
| **Problēma** | VIN `font-mono` rindā bez `break-all`/`truncate`; garš VIN blakus cenai var izspiest izkārtojumu. |
| **Ieteikums** | `min-w-0 break-all` vai divās rindās VIN virs summas. |

### MOB-018 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/b2b/B2bPartnerWalletHome.tsx:253` |
| **Ekrāns** | B2B maciņš |
| **Problēma** | Rinda `whitespace-nowrap overflow-hidden` - garš atmaksas teksts netiek lauzts, tikai apgriezts. |
| **Ieteikums** | Atļaut `text-wrap`/`line-clamp-2` vai ritināšanu ar skaidru indikatoru. |

### MOB-019 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:6046` |
| **Ekrāns** | Admin pasūtījums, plašs modālis |
| **Problēma** | `max-h-[90vh]` bez `dvh` rezerves. iOS adresejoslā saturs var aiziet zem ekrāna. |
| **Ieteikums** | `max-h-[min(90dvh,90vh)]` + `overflow-y-auto` (kā citur projektā). |

### MOB-020 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/IrissScanLinksDrawer.tsx:117` |
| **Ekrāns** | IRISS skenējumu saišu atvilktne |
| **Problēma** | `max-h-[min(88vh,44rem)]` - tikai `vh`. |
| **Ieteikums** | Pievienot `88dvh` variantu pirms `vh`. |

### MOB-021 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/AdminOrderCopilotPanel.tsx:923` |
| **Ekrāns** | Admin Order Copilot (telefons) |
| **Problēma** | Augstums `calc(100vh-5rem)` bez `dvh`. |
| **Ieteikums** | `calc(100dvh-5rem)` ar `vh` fallback. |

### MOB-022 · kļūda · **labots (2. solis)**

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:6463,7404` |
| **Ekrāns** | Admin pasūtījums, sūtīšanas / paziņojumu logi |
| **Problēma** | `max-h-[min(85dvh,720px)]` ir labi; citos logos `min(92vh,720px)` bez `dvh` (`7404`). |
| **Ieteikums** | Vienot visus pasūtījuma modāļus uz `dvh` + `vh` pāri. |

### MOB-023 · dizaina izvēle · lēmums Claude/Nils (caur Dizaineri)

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `app/admin/mobile/pages-glass.css:240-251` |
| **Ekrāns** | Admin PRO dīlera avotu lapa (telefons) |
| **Problēma** | «Ielādēt · kopsumma» ir `position: sticky` apakšā virs tab bar. Nav galvenes sticky, bet var konfliktēt ar tab bar un dubultot CTA sajūtu. |
| **Ieteikums** | Novērtēt, vai CTA paliek tikai dokā/tab bar vai sticky apakšā ir apzināts. |

### MOB-024 · dizaina izvēle · lēmums Claude/Nils (caur Dizaineri)

| Lauks | Vērtība |
|-------|---------|
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:7691-7711` + `AdminMobileChrome.tsx` apakšējais dokis |
| **Ekrāns** | Admin PRO pasūtījums (telefons) |
| **Problēma** | «Saglabāts» statuss/glabāšana galvenē (`trailing`) un darbības apakšējā `amx-dock5` (Sūtīt u.c.). Saskaņā ar principu sekundārās darbības «⋯» - daļa darbību joprojām divās zonās. |
| **Ieteikums** | Dizaina caurskatījums: viena primārā darbība dokā, saglabāšana kā neitrāls tags, pārējais «Vairāk». |

---

## Nākamais solis (ārpus šī PR)

1. Prioritāte: MOB-001, MOB-004 … MOB-011 (sticky + iOS zoom).
2. Katram MOB-ID implementēt uzvedības testu (aizstāt `it.todo` `lib/mobile-layout-audit.test.ts`).
3. Nav automātiska merge; izmaiņas atsevišķos PR pēc Dizainera/Nila apstiprinājuma dizaina punktiem.