# Kustību audits (animācijas, pārejas, prefers-reduced-motion)

Datums: 2026-12-04.

- **Solis 1**: audits (tikai dokumentācija).
- **Solis 2**: droši `prefers-reduced-motion` labojumi (bez izskata maiņas lietotājiem bez PRM). **Atvērti parādi:** MOT-003, MOT-016, MOT-018 (`MOTION_KNOWN_DEBT_COUNT = 3`).

Apjoms: PROVIN publiskā daļa, B2B (`/partneriem`, `globals.css` `.b2b-*`, demo Azvin), admin (PRO + IRISS), IRISS telefona admin (`max-width: 767px`, `admin-mobile.css`, waybill forma, loģistika).

Metode: statiska koda pārbaude (`@keyframes`, `transition`, `animation`, Tailwind `animate-*`, `framer-motion`, `Lenis`, `scroll-behavior`, `setInterval` / `requestAnimationFrame`, `will-change`, autoplay video/iframe). Netika veikts pārlūka manuālais tests (repo noteikums).

Leģenda:

- **Risks**: `a11y` (PRM / vestibulārais), `perf` (layout jank telefonā), `ux` (klikšķa/fokusa aizture), `maint` (nesaskaņots ar pārējo admin motion slāni).
- **«lēmums Claude/Nils»**: dizaina vai produkta izvēle, ne obligāts tehniskais defekts.

Kopsavilkums: admin kārtā ir stiprs slānis (`app/admin/admin-motion.css`, `lib/admin-motion.ts`, globālais PRM blanket `.admin-ios-theme`). Publiskajā daļā PRM ir daudzviet, bet **framer-motion** daļā hero komponentu un **tp5 brand idle** CSS animācijas PRM neaptver. Telefonā joprojām ir **grid-template-rows / width** pārejas, kas var izraisīt layout jank.

---

## Pozitīvie paraugi (nav MOT parāds)

| Vieta | Kas darbojas |
| --- | --- |
| `components/providers/LenisProvider.tsx` | `smoothWheel` izslēgts pie `prefers-reduced-motion` un `pointer: coarse`. |
| `lib/admin-motion.ts` | View transitions izslēgtas ar `prefersReducedMotion()`; morph pill tikai `transform`/`scaleX`. |
| `app/admin/admin-motion.css:420-436` | Globālais admin PRM blanket (1ms animācijas/pārejas). |
| `components/home/v6/HomeCaseTimeline.tsx` | `setInterval` auto-advance apstājas pie PRM. |
| `components/dealer-consent/dealer-consent.module.css` | `shake` izslēgts pie PRM; kļūdas stāvoklis paliek redzams (`ctaSoft`, ne `pointer-events-none`). |
| `app/globals.css` | Google reviews marquee, FAQ, B2B hero, EU karte, diagnostic scan line - ar PRM blokiem. |
| `components/admin/vin-scan-v4/AdminVinScanV4.tsx` | `motion-reduce:animate-none` uz pulse indikatora. |

---

## Atklājumi (parāds)

### MOT-001

**Status (solis 2):** Labots (`useReducedMotion` AzvinHero).

- **Fails:rinda**: `components/demo/azvin/AzvinHero.tsx` (framer `AnimatePresence` / `motion.*`, ~116-156)
- **Scenārijs**: Desktop B2B/Azvin hero ikonu maiņa ar `SWAP_TRANSITION` (0.28s).
- **Risks**: `a11y` - `useReducedMotion()` nav; animācijas turpinās pie sistēmas «Samazināt kustību».
- **Ieteikums**: Kā `HomeRiskAuditGuide.tsx` - `useReducedMotion()` un `transition={{ duration: 0 }}` / statiska maiņa.

### MOT-002

**Status (solis 2):** Labots (`useReducedMotion` Tp5DesktopFeatureIconRow).

- **Fails:rinda**: `components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx` (~12-149)
- **Scenārijs**: Publiskā mājas/pricing hero feature ikonu carousel (framer-motion).
- **Risks**: `a11y` (tas pats kā MOT-001).
- **Ieteikums**: `useReducedMotion()` + instant swap.

### MOT-003

**Status (solis 2):** Atvērts («lēmums Claude/Nils» par idle pulse produktā).

- **Fails:rinda**: `components/test-pricing-5/test-pricing-5.module.css:2562-2597`
- **Scenārijs**: Idle «premium pulse» uz CarVertical/AutoDNA ikonām (3s infinite), desktop lg+.
- **Risks**: `a11y` - nav `@media (prefers-reduced-motion: reduce)` šai klasei (citās vietās failā PRM ir).
- **Ieteikums**: PRM blokā `animation: none` un fiksēts vizuālais stāvoklis.
- **«lēmums Claude/Nils»**: Vai idle pulse vispār paliek produkcijā, vai tikai hover?

### MOT-004

**Status (solis 2):** Labots (swipe spring `duration: 0`, `will-change` tikai bez PRM; uzvedība nemainīta).

- **Fails:rinda**: `components/admin/IrissPasutijumiListRow.tsx:484-523`
- **Scenārijs**: IRISS pasūtījumu saraksts telefonā - swipe ar `motion.div`, `will-change-transform` pastāvīgi.
- **Risks**: `a11y` + `perf` - swipe spring turpinās pie PRM; `will-change` uz kartes priekšējās plāksnes.
- **Ieteikums**: Ja PRM - parastā `div` bez drag animācijas (tikai reveal pogas) vai `useReducedMotion()` no framer.

### MOT-005

**Status (solis 2):** Labots (`MotionConfig reducedMotion="user"` ap sarakstu).

- **Fails:rinda**: `components/admin/IrissPasutijumiListClient.tsx:5` + saraksta drag loģika
- **Scenārijs**: Desktop IRISS saraksta kārtošana ar `framer-motion` `Reorder`.
- **Risks**: `a11y` - drag/reorder animācijas pie PRM; `perf` - smagāka bibliotēka sarakstā.
- **Ieteikums**: PRM režīmā atslēgt Reorder vai importēt to dinamiski tikai pie drag sākuma.

### MOT-006

**Status (solis 2):** Labots (PRM `urgentPanel` / `expand` `transition: none`).

- **Fails:rinda**: `components/home/v6/hero-v6.module.css:385-403`
- **Scenārijs**: «Steidzams» panelis hero kartītē (grid-template-rows + opacity).
- **Risks**: `perf` telefonā - layout animācija; PRM blokā (`679+`) šie selektori **nav** iekļauti.
- **Ieteikums**: PRM blokā `transition: none` + tūlītējs atvērums.

### MOT-007

**Status (solis 2):** Labots (kopā ar MOT-006 `.expand` PRM blokā).

- **Fails:rinda**: `components/home/v6/hero-v6.module.css:629-636` (mobilais sheet)
- **Scenārijs**: Apakšējā sheet atvēršana ar `grid-template-rows`.
- **Risks**: `perf` (layout) uz 390px; PRM blokā sheet animācija izslēgta, bet **ne** grid pāreja.
- **Ieteikums**: PRM alternatīva bez `grid-template-rows` (display/visibility) vai instant toggle.

### MOT-008

**Status (solis 2):** Labots (`motion-reduce:animate-none` admin skeleton / busy stāvokļi).

- **Fails:rinda**: `app/admin/loading.tsx:12-16`, `app/admin/iriss/loading.tsx:13-17`, `components/admin/IrissStaffUsersClient.tsx:739-742`, `components/admin/IrissPavadzimesPlateStrip.tsx:26-28`, `components/admin/AdminVinScanPanel.tsx:123`, `components/admin/AdminVinScanSourceTable.tsx:62`
- **Scenārijs**: Route loading un datu gaidīšana ar Tailwind `animate-pulse`.
- **Risks**: `a11y` - pulse (~2Hz) pie PRM; admin blanket samazina uz 1ms, bet Tailwind keyframes joprojām definēti.
- **Ieteikums**: Vienot ar `AdminVinScanV4` - `motion-reduce:animate-none` vai statisks pelēks bloks.

### MOT-009

**Status (solis 2):** Labots (lokāls PRM `iriss-logistika.css`).

- **Fails:rinda**: `app/admin/iriss/logistika/iriss-logistika.css:521-574`, `1416`, `1531` u.c.
- **Scenārijs**: Loģistikas karte: pin/dot bounce (0.55s infinite), spinner (0.7s).
- **Risks**: `maint` - nav lokāla PRM; paļaujas uz globālo admin blanket (`admin-motion.css:420`).
- **Ieteikums**: Lokāls PRM bloks dokumentācijai un drošībai, ja loģistika kādreiz tiek renderēta ārpus `.admin-ios-theme`.
- **Frekvence**: bounce ~1.8 Hz (zem 3 Hz sliekšņa).

### MOT-010

**Status (solis 2):** Labots (PRM `pd-tg` / `pde-sw` slēdži).

- **Fails:rinda**: `components/iriss-piedavajumi/piedavajumi.css:710`, `1356` (slēdžu `::after`)
- **Scenārijs**: IRISS piedāvājumu admin slēdži (PDF/Saitē u.c.) - `transition: left`.
- **Risks**: `perf` - layout horizontālā ass; PRM blokā (`675+`) nav `.sw::after` / `.pde-sw`.
- **Ieteikums**: PRM: `transition: none` un tūlītēja pozīcija.

### MOT-011

**Status (solis 2):** Labots (PRM `.mf .prog span`).

- **Fails:rinda**: `components/admin/IrissWaybillMobileForm.module.css:418`
- **Scenārijs**: Pavadzīmes mobilā forma - progresa josla ar `transition: width 0.6s`.
- **Risks**: `perf` telefonā, kad atjauninās API statuss; PRM failā ir tikai `.howChevron` (`602+`).
- **Ieteikums**: PRM: bez width animācijas; transform: scaleX no kreisās malas.

### MOT-012

**Status (solis 2):** Labots (PRM `transition: none` izvēlnes pogai un saitēm; layout animācijas nemainītas).

- **Fails:rinda**: `app/globals.css:1898-1905` (`.provin-menu-btn i`)
- **Scenārijs**: Publiskā telefona izvēlne - hamburgera līnijas ar `transition: transform, top, width`.
- **Risks**: `perf` - animē `top` un `width`, ne tikai transform.
- **Ieteikums**: Tikai transform/opacity (cross ikona); PRM media query šim blokam pārbaudīt/atsevišķi.

### MOT-013

**Status (solis 2):** Labots (PRM `provin-timeline-mini > i`).

- **Fails:rinda**: `app/admin/admin-pro-order-theme.css:548`
- **Scenārijs**: PRO pasūtījuma admin progress/thin bar `transition: width`.
- **Risks**: `perf` adminā (reti smagi, bet layout).
- **Ieteikums**: scaleX transform vai instant update pie PRM.

### MOT-014

**Status (solis 2):** Labots (`motion-reduce:will-change-auto` hero ikonām un IRISS sociālajiem).

- **Fails:rinda**: `components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx:25`, `components/demo/azvin/AzvinHero.tsx:38`, `components/IrissSocialIcons.tsx:29-30`
- **Scenārijs**: Dekoratīvas pogas ar `will-change-[transform,...]` vai `will-change` visa laikā.
- **Risks**: `perf` - lieks kompozīcijas slānis un atmiņa, īpaši daudz elementu.
- **Ieteikums**: `will-change` tikai uz `:hover`/`.admin-moving` ekvivalentu klasi, max ~300ms (kā admin motion spec).

### MOT-015

**Status (solis 2):** Labots (`anchors: !reducedMotion` Lenis).

- **Fails:rinda**: `components/providers/LenisProvider.tsx:46-47`
- **Scenārijs**: Lenis `anchors: true` paliek ieslēgts arī kad `smoothWheel` false pie PRM.
- **Risks**: `a11y` - enkuru saites var joprojām gludināti ritināt (atkarīgs no Lenis versijas).
- **Ieteikums**: Pārbaudīt uzvedību; pie PRM `anchors: false` vai native `scrollIntoView`.

### MOT-016

**Status (solis 2):** Atvērts («lēmums Claude/Nils» par publisko view-transition).

- **Fails:rinda**: `app/globals.css:1737-1739`, `1882-1894`
- **Scenārijs**: Publiskā vietne `@view-transition { navigation: auto }`.
- **Risks**: `a11y`/`ux` - pilnekrāna cross-fade/slide starp lapām; PRM samazina `::view-transition-*` animāciju, bet API joprojām aktivizējas.
- **Ieteikums**: «lēmums Claude/Nils» - vai atstāt tikai admin vt (`lib/admin-motion.ts`) un publiskajā izslēgt.

### MOT-017

**Status (solis 2):** Labots (countdown `setInterval` 60s pie PRM; normāli 1s).

- **Fails:rinda**: `components/promo/BlackFridayB.tsx:52-53`
- **Scenārijs**: Akcijas countdown atjaunina `setNow` katru 1s (promo banner).
- **Risks**: `ux`/`a11y` - digit churn; nav saistīts ar CSS PRM (teksts mainās joprojām).
- **Ieteikums**: Pie PRM atjaunināt retāk (60s) vai statisks laiks līdz beigām; CSS: `components/promo/black-friday-b.module.css` jau ir PRM (`771+`), bet `black-friday-promo.module.css` ir statisks.

### MOT-018

**Status (solis 2):** Atvērts («lēmums Claude/Nils» par grid collapsible izņēmumu; admin blanket jau samazina).

- **Fails:rinda**: `components/admin/AdminCollapsibleShell.tsx:172-174`, `app/admin/admin-motion.css:217-225`
- **Scenārijs**: Admin bloku sakļaušana ar `grid-template-rows` un 260ms timeout pirms demontāžas.
- **Risks**: `perf` telefonā; `ux` - saturs vēl 260ms DOMā pēc aizvēršanas.
- **Ieteikums**: Jau samazināts uz 1ms pie PRM; **«lēmums Claude/Nils»**: vai layout grid ir pieņemams izņēmums (komentārs admin-motion.css:217).
- **Piezīme**: Nav klasiska «kļūdas slēpšana» - kļūdu lauki parasti ārpus collapis.

### MOT-019

**Status (solis 2):** Labots (PRM jau bija solis 1; bez koda izmaiņām).

- **Fails:rinda**: `components/home/v6/home-case-timeline.module.css:89`, `572-588`
- **Scenārijs**: Case study progresa josla animē `width` starp notikumiem.
- **Risks**: `perf` - layout; PRM izslēdz transition uz `.progress i`, bet auto `setInterval` joprojām stājas manuālā pause režīmā.
- **Ieteikums**: Papildus width -> scaleX; PRM jau ir, pārbaudīt Lighthouse uz 390px.

### MOT-020

**Status (solis 2):** Labots (apvienots ar MOT-010 `pde-sw` PRM).

- **Fails:rinda**: `components/iriss-piedavajumi/piedavajumi.css:1356` (`.pde-sw::after`, sk. arī MOT-010)
- **Scenārijs**: Otrais piedāvājumu slēdžu variants (redaktora UI).
- **Risks**: `perf` (left transition); tāds pats kā MOT-010.
- **Ieteikums**: Apvienot PRM noteikumu visiem slēdžiem failā.

---

## Bibliotēkas un mehānismi

| Mehānisms | Atrasts | PRM / piezīmes |
| --- | --- | --- |
| `framer-motion` | `AzvinHero`, `Tp5DesktopFeatureIconRow`, `HomeRiskAuditGuide` (ar PRM), `IrissPasutijumi*` | Daļēji |
| `Lenis` | `LenisProvider` | `smoothWheel` respektē PRM |
| `scroll-behavior: smooth` | `app/globals.css:103-106` tikai coarse + `no-preference` | Labi |
| Autoplay video | `AdminMobileVinCameraSheet`, `Scanner.tsx` (kamera), YouTube pēc lietotāja klikšķa | Kamera: funkcionāli |
| `setInterval` / `rAF` | Daudz admin polling (15-60s); `HomeCaseTimeline`, promo | Lielākajai daļai ir `clearInterval` / cleanup (piem. `IrissStaggerShell.tsx:351-355`, `IrissVpnControl.tsx:40`) |
| Mirgošana >3 Hz | Nav atrasts tipisks kļūdains flash (menu-wiggle alternate 0.3s ir ~1.7 Hz pilnā ciklā) | - |
| PDF kods | Nav auditēts (pēc uzdevuma) | - |

---

## Tīrīšana (setInterval / requestAnimationFrame)

Ne visas instances tika rindoti. Paraugi **ar** cleanup: `BlackFridayB.tsx`, `BlackFridayPromo.tsx`, `HomeCaseTimeline.tsx`, `IrissStaggerShell.tsx`, `BlogPostToc.tsx`, tipisks admin polling ar `return () => clearInterval`.

Papildu manuālai pārbaudei (ārpus šī PR): reti lietoti admin paneļi (`AdminTraficomFiAutoPanel`, `OrderDetailWorkspace` intervali) - grep `setInterval` bez `return` blakus.

---

## Kļūdu stāvokļi un animācijas

- **Labs**: `DealerConsentField` shake tikai pie `errorTick`; PRM izslēdz shake; pasūtīšanas poga paliek klikšķināma (`ctaSoft`).
- **Labs**: Hero VIN/URL kļūdas bez opacity transition, kas slēptu tekstu.
- **Nav atrasts**: tipisks anti-pattern «error message ar opacity:0 transition» publiskajā checkout (īsa pārbaude `HeroOrderCardV6.tsx`).

---

## Nākamie soļi

1. Produkta lēmumi: MOT-003 (idle pulse), MOT-016 (publiskā view-transition), MOT-018 (grid collapsible).
2. Ja MOT-003 paliek: PRM CSS tp5 brand idle (bez maiņas normālajam režīmam).

Tests: `lib/motion-audit.test.ts` (`MOTION_KNOWN_DEBT_COUNT = 3`, `it.todo` tikai atvērtajiem MOT).