# Fontu ielāde un diakritika (1. solis audits)

Datums: 2026-12-04. Apjoms: PROVIN publiskā vietne, admin, IRISS, B2B (`/b`, `/[locale]/partneriem`, `embed/provin-business.js`), klienta saites (`/s`, `/klienta-atskaite`), e-pastu HTML. **Nav** produkta labojumu šajā solī; PDF ģenerācijas kods netika mainīts.

Metode: statiska koda pārbaude (`next/font`, `@font-face`, Google Fonts `<link>`, SVG/canvas `font-family`, e-pastu stili). Nav reālu tīkla pieprasījumu, nav pārlūka renderējuma.

## Kopsavilkums

| Joma | Inter / latviešu | Kirilica (RU B2B) | Google Fonts (GDPR) |
| --- | --- | --- | --- |
| Saknes `RootHtml` (lielākā daļa app) | `latin` + `latin-ext` + `cyrillic`, `display: swap`, `adjustFontFallback: true` | Jā (`cyrillic`; bez `cyrillic-ext`) | Nē (self-host caur Next) |
| IRISS piedāvājums `/p`, auto saite `/a` | Tikai `font-sans` / `--font-inter` bez mainīgā | Nav īpašas ielādes | Nē, bet arī nav Inter |
| E-pasti + partneru embed + daži admin iframe | Fallback uz sistēmas fontu; Inter vārds bez garantētas ielādes | Tāpat | Jā (vairākās vietās) |
| PDF (atskaites) | Iegults `public/fonts/report-inter` ar `latin-ext` | `cyrillic` + `cyrillic-ext` WOFF2 | Noņemts ģenerēšanas laikā |

## Pozitīvie atradumi (nav parāds)

| ID | Vieta | Kas ir kārtībā |
| --- | --- | --- |
| FONT-OK-01 | `components/RootHtml.tsx:12-17` | `Inter` no `next/font/google`: apakškopas `latin`, `latin-ext`, `cyrillic`; `display: "swap"` (FOUT, ne FOIT); `adjustFontFallback: true` (CLS samazinājums); `variable: "--font-inter"`. |
| FONT-OK-02 | `app/globals.css:3-5` | `font-sans` ķēde uz `var(--font-inter)` + sistēmas rezerve. |
| FONT-OK-03 | `app/admin/layout.tsx:55`, `app/[locale]/layout.tsx:102`, `app/b/layout.tsx:22` u.c. | Admin, publiskā locale (ar `ru`), B2B saites lieto `RootHtml`. |
| FONT-OK-04 | `components/admin/iriss-lv-dealer-plate-font.ts:4-8` | `Barlow_Condensed`: `latin` + `latin-ext`, `display: swap`, svari 500-700. |

## PDF fonti (tikai dokumentācija, kods nemainīts)

| Vieta | Saturs | Diakritika / RU |
| --- | --- | --- |
| `lib/report-pdf-fonts.ts:2-7` | `REPORT_INTER_SUBSETS`: `inter-latin`, `inter-latin-ext`, `inter-cyrillic`, `inter-cyrillic-ext` ar `unicode-range` | Latviešu apakškopa ir `latin-ext`; kirilica pilna pamatā + paplašinājums |
| `public/fonts/report-inter/*.woff2` | Statiskie un mainīgie Inter faili atskaitēm | Atbilst augstāk minētajām kopām |
| `lib/report-pdf-fonts.ts:35` | PDF iegulšanā `font-display: block` | Apzināti drukai (nav web FOUT) |
| `lib/report-pdf-fonts.ts:44-48` | `embedReportInterFonts()` noņem `fonts.googleapis.com` no HTML pirms PDF | Web priekšskatījuma HTML vēl var saturēt Google saites (sk. FONT-007) |
| `lib/iriss-pasutijums-pdf-html.ts:438-440` | Izejas HTML satur Google Fonts saiti | PDF maršruts aizvieto ar iegulto Inter (nav šī audita labojumu) |

## Zināmi parādi (FONT-001..)

Katrā rindā: fails:rinda, scenārijs, risks, ieteikums. Vizualizācijas / zīmola izvēles atzīmētas ar **lēmums Claude/Nils**.

### FONT-001

- **Vieta:** `app/p/layout.tsx:20-26`, `app/a/layout.tsx:20-26`
- **Scenārijs:** IRISS publiskais piedāvājums (`/p/...`) un auto koplietošana (`/a/...`) renderē savu `<html>` bez `RootHtml`; importē `globals.css`, bet `--font-inter` netiek iestatīts.
- **Risks:** `font-sans` nokrīt uz `-apple-system` / Arial. Latviešu teksts parasti redzams, bet nav zīmola Inter, iespējama metriku atšķirība (CLS/svari) pret pārējo PROVIN.
- **Ieteikums:** 2. solī: vai nu `RootHtml`, vai atsevišķs `next/font` + `lang` šiem apvalkiem (mainīt izskatu minimāli, pārbaudīt mobilā).

### FONT-002

- **Vieta:** `components/admin/LvDealerPlate.tsx:65-95` (SVG `<text fontFamily="Barlow Condensed, ...">`), `components/admin/iriss-lv-dealer-plate-font.ts`
- **Scenārijs:** `next/font` Barlow tiek pievienots ap SVG wrapperim, bet SVG teksts referencē literal `"Barlow Condensed"`, ne `irissLvDealerPlateFont.style.fontFamily`.
- **Risks:** CSDD numura zīmes var renderēties ar `Arial Narrow`, ne ar ielādēto Barlow. **lēmums Claude/Nils:** vai plāksnēm jāizmanto Barlow, vai pietiek ar sistēmas šauro sans.
- **Ieteikums:** 2. solī: SVG `fontFamily` sasaistīt ar `next/font` style; vai atteikties no Barlow ielādes un dokumentēt Arial kā apzinātu izvēli.

### FONT-003

- **Vieta:** `components/admin/iriss-lv-transit-plate-font.ts:1-8` (nav importētāju ārpus faila)
- **Scenārijs:** `irissLvTransitPlateFont` definēts ar `subsets: ["latin"]` tikai, bet nekur netiek lietots.
- **Risks:** Nekas nelādējas šī faila dēļ (tree-shake), bet reģistrs maldina; tranzīta plāksnēm nav vienotas fontu stratēģijas.
- **Ieteikums:** 2. solī: vai pievienot tranzīta UI, vai dzēst failu; ja tranzīts ar latviešu tekstu apakšā, vērtēt `latin-ext`.

### FONT-004

- **Vieta:** `lib/email/email-layout.ts:375`, `lib/email/email-layout.ts:42` (`EMAIL_FONT`)
- **Scenārijs:** Klientu un B2B e-pastu `<head>` ielādē `https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap`.
- **Risks:** GDPR / privātums (Google kā trešā puse pie e-pasta atvēršanas); daļa klientu (Outlook) tāpat neielādē ārējo CSS - paliek system-ui. `display=swap` URL ir, bet bez eksplicīta `latin-ext` parametram ārpus Google ģenerētā CSS.
- **Ieteikums:** 2. solī: tikai web-safe stack e-pastos (Inter vārds bez @font-face), vai hostēt WOFF2 pie `provin.lv/email/` (svara izmaksas). Juridisks: saskaņot ar privātuma politikā minēto Google e-pastu kontekstu.

### FONT-005

- **Vieta:** `public/embed/provin-business.js:156-161`
- **Scenārijs:** Partnera lapā ievietota poga injicē Google Fonts (`Inter` 600 un 800), ja nav `data-provin-font`.
- **Risks:** Partnera domēnā notiek pieprasījums uz Google (GDPR attiecināmība uz partneri + PROVIN embed). Latviešu sauklis pogā var būt bez `latin-ext` ja Inter latin kopā ietilpst atsevišķi glifi.
- **Ieteikums:** 2. solī: self-host minimālo Inter fragmentu no `www.provin.lv` vai pilnīgs system-ui stack embedā. **lēmums Claude/Nils:** vai embed drīkst mainīt partnera lapas fontu ielādi.

### FONT-006

- **Vieta:** `components/admin/UnifiedMileageIframe.tsx:20`
- **Scenārijs:** Admin tabulas priekšskatījuma `iframe` `srcDoc` satur Google Fonts, kaut admin čaula jau ir ar `next/font` Inter.
- **Risks:** Dubults Inter avots (Next self-host + Google); lieks tīkls un CSP ziņojumi; neatkarīgs no lapas fonta mainīgā.
- **Ieteikums:** 2. solī: no iframe noņemt Google; paļauties uz `getClientReportPrintCss()` un Inter no vecāka loga, vai iegult minimālu `@font-face` no `public/fonts` (tikai preview, ne PDF ceļš).

### FONT-007

- **Vieta:** `lib/client-report-html.ts:5320`, `lib/client-report-html.ts:5600-5602`
- **Scenārijs:** Pilna atskaites HTML (admin ekrāna / pārlūka priekšskatījums, klienta saites satura ģenerācija) iekļauj Google Fonts. PDF servera ceļš to aizvieto (`embedReportInterFonts`).
- **Risks:** Web skatījumā lietotājs saņem Google pieprasījumu; neatbilst tam, ka production PDF ir self-host. Diakritika atkarīga no Google CSS unicode-range.
- **Ieteikums:** 2. solī atsevišķi no PDF: web preview lietot `/fonts/report-inter` vai koplietotu CSS ar `next/font` ekvivalenci. **Šajā solī PDF kodu nemainīt.**

### FONT-008

- **Vieta:** `lib/select-consultation-report-html.ts:338`
- **Scenārijs:** PROVIN SELECT konsultācijas HTML drukai pārlūkā ar Google Fonts `Inter` 400-700.
- **Risks:** Tāds pats kā FONT-007 (ārējais Google, admin/drukā konteksts).
- **Ieteikums:** 2. solī vienota web HTML fontu stratēģija ar atskaitēm.

### FONT-009

- **Vieta:** `components/RootHtml.tsx:13` (`subsets` bez `cyrillic-ext`)
- **Scenārijs:** B2B / publiskā `ru` locale lieto to pašu Inter ielādi.
- **Risks:** Retāki kirilicas paplašinātie simboli var nokrist uz rezerves (parasti pamata kirilica pietiek).
- **Ieteikums:** 2. solī: pievienot `cyrillic-ext`, ja RU tulkojumos parādās valodas ārpus pamatkopas. **lēmums Claude/Nils:** vai RU saturā tādi simboli ir reāli.

### FONT-010

- **Vieta:** `lib/email/html-templates.ts:361`
- **Scenārijs:** Viena admin / iekšējā CTA poga izmanto tikai `system-ui` stack, kamēr pārējais e-pasts ir `Inter` + Google `<link>`.
- **Risks:** Vizuāla nedaudzības atšķirība pogās; nav diakritikas problēmas (poga latviski ar parastajiem burtiem).
- **Ieteikums:** 2. solī: vienot e-pasta tipogrāfiju vai apzināti atstāt system-ui drošībai. **lēmums Claude/Nils.**

## Papildu novērojumi (bez atsevišķa parāda ID)

| Temats | Vieta | Piezīme |
| --- | --- | --- |
| Preload | Visa app | `next/font` pats optimizē; manuālu `<link rel="preload">` nav (parasti nav vajadzīgs). |
| Svari | `RootHtml` Inter | Mainīgais fonts 100-900; UI galvenokārt 400-800. Pilns diapazons ir mazliet lielāks fails, bet viens avots. |
| SVG / canvas | `components/admin/IrissHomeLogisticsPins.tsx:18`, `components/seo/VinCheckArticle.tsx:31`, `components/home/v6/HomeDealerStory.tsx:129` | Teksts manto CSS / Inter vārdu vai sistēmu; nav atsevišķa webfont ielādes. |
| OG ikonas | `app/icon.tsx:20`, `app/apple-icon.tsx` | `system-ui` (tikai ASCII «PROVIN»). |
| CSP | `lib/csp.ts:16-19`, `lib/csp.ts:68-70` | Atļauj `fonts.googleapis.com` / `gstatic` (admin HTML + report-only). |
| Maketi ārpus Next | `social-banner/*.html`, `scripts/*.html` | Google Fonts dev/fixture HTML; nav production maršrutu. |
| Admin tīmekļa fontu CSP | `lib/csp.test.ts` | Tests apstiprina Google Fonts atļauju admin HTML dokumentiem. |

## 2. solis (ārpus šī PR)

- Izstrādāt `FONT-001`..`FONT-010` labojumus atsevišķos PR pēc prioritātes (GDPR: FONT-004, FONT-005; zīmols: FONT-001; IRISS plāksnes: FONT-002).
- Pēc izmaiņām: noņemt atbilstošos `it.todo` un samazināt `FONTS_KNOWN_DEBT_COUNT`.
- Vizuālu regresiju pārbaudīt uz īstām ierīcēm (ne tikai emulators), īpaši `/p`, `/ru`, e-pasts Outlook/Gmail.