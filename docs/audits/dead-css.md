# Nelietots un dublēts CSS (PROVIN / IRISS / B2B)

Datums: 2026-12-04. **Solis 1:** audits + `it.todo`. **Solis 2 (2026-12-04):** izdzēsti tikai statusa „droši” atradumi, kurus apstiprināja `rg` (skat. zemāk). **Solis 3 (2026-12-04):** atlikušie „droši” punkti pēc atkārtota `rg` (daļēji CSS-010, CSS-025, CSS-029). Izskats nav mērķēti mainīts.

### Solis 2 - izpildīts

| ID | Darbība |
| --- | --- |
| CSS-002..007 | Noņemts legacy bloks `app/globals.css` |
| CSS-014 | Noņemts `provin-whatsapp-fab` v1 (aktīvs `provin-whatsapp-fab2`) |
| CSS-019, CSS-020 | Noņemts `.am-topbar-sticky` no admin CSS; screenshots skripts uz `.am-topbar` |
| CSS-027 | Noņemts tp5 `dealerInline*` / `dealerUnified*` bloks |
| CSS-031 | Noņemts hero-v6 `.incLink` / `.guaranteeNote` |
| CSS-038 | Noņemts ar CSS-004 (`rotateSlow`) |

### Solis 3 - izpildīts

| ID | Darbība |
| --- | --- |
| CSS-009 | Noņemts `.order-form-hero-field*` no `globals.css` (`order-form-hero-field-error` paliek TSX) |
| CSS-010 | Noņemti modifikatori `--fab|--stack|--fit|--viewport-pin|--header-compact`; `--wide` paliek (`OrderForm`) |
| CSS-011 | Noņemts `.about-provin-body*` / `.about-provin-accent*`; punchline/signature/axis-line paliek |
| CSS-013 | Noņemts `.lab-chrome-cta` |
| CSS-021 | Noņemts `.admin-mobile-nav-title` |
| CSS-025 | Noņemts `.pageRoot` / `.pageCanvasTail`; `.homePageCanvas` paliek |
| CSS-026 | Noņemts `.inactiveGroup` un light-theme atliekas |
| CSS-028 | Noņemts `.dealerBrandGrid` / `Check` / `Wrap` / `ExtraNote` |
| CSS-029 | Noņemts neizmantotais tab/breakdown UI; `catalogPopularBadge*`, `mobileNewBadge` paliek |
| CSS-030 | Noņemts `.cancelNoteDesktop`, `.bodySection`, `.compactSection` |

### Solis 3 - apzināti atlikts (nav dzēsts)

| ID | Iemesls |
| --- | --- |
| CSS-016, CSS-018 | `@theme` tokeni (Tailwind v4; nav mainīts) |
| CSS-039 | `@keyframes provin-google-reviews-scroll` saistīts ar CSS-015 (lēmums) |

### Solis 2 - apzināti atstāts

| ID | Iemesls |
| --- | --- |
| CSS-001 | `demo/page.module.css` ir **kopīgs hero modulis** (20+ `import` uz `/[locale]/page` u.c.), ne mirušs fails |

Apjoms: `app/globals.css`, `app/admin/admin-motion.css`, admin/mobile un IRISS tēmu CSS, `*.module.css`, globālās `.b2b-*`, `components/test-pricing-5` (tp5), `components/home/v6` (hero/sections), Tailwind v4 (`@import "tailwindcss"`, `@theme`).

Izslēgts: PDF ģenerēšanas HTML/stili (`lib/client-report-*.ts`, `lib/csdd-bloki-pdf-html.ts` u.c.), `public/vendor/pdfjs`, `j34/mockup/` (nevajag production deploy).

## Metode

1. Automātiska klaseņu ekstrakcija no CSS un krustpārbaude ar `.tsx/.ts` (arī `styles.*`, `tp5Styles.*`, `heroStyles.*`, `cn`/`clsx` virknes).
2. Katram augstas ticamības atradumam manuāls `rg` pierādījums (skat. katra CSS-ID bloku).
3. Dinamiski saliktas klases: meklēts arī fragmenti un moduļu prefiksi; **neapgalvojam 100 % pilnumu** visiem ~50 failiem bez viltus pozitīvu riska (markējums „pārbaude” / „lēmums”).
4. Tailwind 4: nav atsevišķa `tailwind.config` safelist; utilities no `@theme` un `@source` (noklusējuma saturs) - atsevišķs punkts par dinamiskām utilitātēm.

Legenda statusam:

| Statuss | Nozīme |
| --- | --- |
| **droši** | Komponentēs nav atsauces; dzēšana vai konsolidācija maz ticama lauzīs UI |
| **lēmums** | Jāapstiprina dizains / vai jāpārbauda reti ceļi (tēma, JS, nākotnes makets) |
| **ne tagad** | Apzināta parādsaistība; skaitīta `DEAD_CSS_KNOWN_DEBT_COUNT` |

## Kopsavilkums

| Metrika | Vērtība |
| --- | ---: |
| CSS faili repo (bez `j34/mockup`, bez PDF) | 48 |
| Automātiski aizdomīgas globālās klases `globals.css` (bez `.tsx` atsauces) | 37 |
| Automātiski aizdomīgas moduļu klases (tp5 izlase) | 40+ |
| Reģistrēti audita punkti CSS-001..CSS-042 | 42 |
| Atlikušie `it.todo` (`DEAD_CSS_KNOWN_DEBT_COUNT`) | 20 |
| Solis 2 + 3 noņemtas CSS rindiņas (apt.) | ~790 |
| `!important` `app/globals.css` | 32 |
| `!important` `app/admin/iriss/iriss-admin.css` | 231 |

---

### CSS-001

- **Vieta:** `app/[locale]/demo/page.module.css` (fails kopā ~250 rindiņas)
- **Pierādījums:** `rg 'page\\.module'` un `rg 'styles\\.' app/\\[locale\\]/demo` - 0 rezultātu; ir tikai `layout.tsx`, nav `page.tsx`.
- **Risks:** zems; maršruts bez lapas.
- **Ieteikums:** dzēst moduli vai piesaistīt eksistējošai demo lapai.
- **Statuss:** ~~droši~~ **atstāts** (solis 2): fails aktīvi lietots; jāpārdēvē ceļš vēlāk

### CSS-002

- **Vieta:** `app/globals.css:139` `.home-scroll-surface`
- **Pierādījums:** `rg 'home-scroll-surface|HomeScrollSurface' --glob '*.{tsx,ts}'` - 0; komentārā minēts `HomeScrollSurface`, komponents vairs nav.
- **Risks:** zems; mājas scroll tint ceļš noņemts.
- **Ieteikums:** dzēst klasi un saistītos komentārus.
- **Statuss:** **izpildīts** (solis 2)

### CSS-003

- **Vieta:** `app/globals.css:31` `--home-surface-t`
- **Pierādījums:** `rg 'home-surface-t' .` - tikai definīcija `globals.css`.
- **Risks:** zems; mainīgais netiek atjaunināts no JS.
- **Ieteikums:** dzēst kopā ar CSS-002 atliekām.
- **Statuss:** **izpildīts** (solis 2)

### CSS-004

- **Vieta:** `app/globals.css:146` `.hero-bg-extended`, `:169-202` `.hero-speedo-bezel`, `.hero-speedo-needle`, `@keyframes heroSpeedoNeedleSweep`
- **Pierādījums:** `rg 'hero-speedo|hero-bg-extended|heroSpeedoNeedleSweep' --glob '*.{tsx,ts,css}'` - tikai `globals.css`.
- **Risks:** zems; vecais hero speedometer UI.
- **Ieteikums:** dzēst bloku; hero v6 module sedz vizuāli citādi.
- **Statuss:** **izpildīts** (solis 2)

### CSS-005

- **Vieta:** `app/globals.css:613-645` `.hero-approved-reveal`, `.hero-approved-char`, `@keyframes hero-approved-char-in`
- **Pierādījums:** `rg 'hero-approved' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 2)

### CSS-006

- **Vieta:** `app/globals.css:660-690` `.provin-lift`, `.provin-lift-strong`, `.provin-lift-subtle`
- **Pierādījums:** `rg 'provin-lift' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst vai aizstāt ar Tailwind utilītām ja vajag nākotnē.
- **Statuss:** **izpildīts** (solis 2)

### CSS-007

- **Vieta:** `app/globals.css:751-784` `.provin-noise`, `.provin-noise-dark`, `.home-below-hero-cloud-layer`, `.provin-wireframe-float`, `@keyframes provin-wireframe-float`
- **Pierādījums:** `rg 'provin-noise|home-below-hero|provin-wireframe-float' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst legacy dekorāciju.
- **Statuss:** **izpildīts** (solis 2); `.home-below-hero` (bez `-cloud-layer`) paliek

### CSS-008

- **Vieta:** `app/globals.css:794-920` `nav.site-section-rail`, `.site-section-rail__links`, `.home-rail-label` u.c.
- **Pierādījums:** `rg 'site-section-rail|home-rail-label|site-rail-axis' --glob '*.{tsx,ts}'` - 0.
- **Risks:** vidējs; sānu navigācijas makets var atgriezties.
- **Ieteikums:** dzēst pēc dizaina apstiprinājuma; v6 izmanto citu struktūru.
- **Statuss:** lēmums

### CSS-009

- **Vieta:** `app/globals.css:395-430` `.order-form-hero-field--card`, `.order-form-hero-field--invalid`
- **Pierādījums:** `rg 'order-form-hero-field' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst; hero forma lieto tp5/v6 moduļus.
- **Statuss:** **izpildīts** (solis 3)

### CSS-010

- **Vieta:** `app/globals.css:539-605` `.provin-home-pill-cta--fab|--stack|--fit|--viewport-pin|--header-compact`
- **Pierādījums:** `rg 'provin-home-pill-cta--(fab|stack|fit|viewport-pin|header-compact)'` - 0; `--wide` lietots `OrderForm.tsx`.
- **Risks:** zems fab variantiem.
- **Ieteikums:** dzēst neizmantotos modifikatorus.
- **Statuss:** **izpildīts** (solis 3, daļēji: `--wide` paliek)

### CSS-011

- **Vieta:** `app/globals.css:1111-1138` `.about-provin-body`, `.about-provin-body--primary|--muted`, `.about-provin-accent`
- **Pierādījums:** `rg 'about-provin-body|about-provin-accent' --glob '*.{tsx,ts}'` - 0; `IrissSection` lieto `about-provin-section`, `lib/home-layout.ts` lieto `about-provin-punchline*`.
- **Risks:** zems.
- **Ieteikums:** dzēst neatbilstošos selektorus.
- **Statuss:** **izpildīts** (solis 3)

### CSS-012

- **Vieta:** `app/globals.css:1183-1260` `.home-service-comparison-title-pro`, `.home-hero-intro-scrim-gradient`, `.home-site-rule`, `.home-iriss-prose`, `.home-footer-scrim`
- **Pierādījums:** `rg 'home-service-comparison|home-hero-intro-scrim|home-site-rule|home-footer-scrim' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems līdz vidējs (footer scrim).
- **Ieteikums:** dzēst pēc `home-footer-scrim` vizuālās pārbaudes.
- **Statuss:** lēmums

### CSS-013

- **Vieta:** `app/globals.css:1271` `.lab-chrome-cta`
- **Pierādījums:** `rg 'lab-chrome-cta' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems (dev/demo).
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 3)

### CSS-014

- **Vieta:** `app/globals.css:1316-1388` `.provin-whatsapp-fab`, `.provin-whatsapp-fab__ring|__icon|__svg` (v1)
- **Pierādījums:** `components/WhatsAppFab.tsx` lieto `provin-whatsapp-fab2`; `rg 'provin-whatsapp-fab[^2]' --glob '*.tsx'` - 0.
- **Risks:** zems; duplicēts ar `.provin-whatsapp-fab2` tajā pašā failā (~1805).
- **Ieteikums:** dzēst v1 bloku.
- **Statuss:** **izpildīts** (solis 2)

### CSS-015

- **Vieta:** `app/globals.css:1412-1572` Google atsauksmju maršruts: `.provin-google-review-stars`, `.provin-google-reviews-marquee`, `.provin-google-review-card*` u.c.
- **Pierādījums:** `rg 'provin-google-review' --glob '*.tsx'` - 0; `HomeReviewsV6` lieto `sections-v6.module.css` / `hero-v6.module.css`.
- **Risks:** vidējs; vecais marquee UI.
- **Ieteikums:** dzēst globālo bloku pēc v6 pārklājuma apstiprinājuma.
- **Statuss:** lēmums

### CSS-016

- **Vieta:** `app/globals.css:3-27` `@theme` - `--color-apple-subtle`, `--color-apple-fill`, `--color-provin-accent-muted`, `--color-provin-surface-2`, `--color-provin-ink`, `--color-canvas-warm`, `--color-provin-green`, `--color-provin-green-dark`
- **Pierādījums:** `rg 'apple-subtle|apple-fill|canvas-warm|provin-accent-muted|provin-surface-2|provin-ink|provin-green' --glob '*.{tsx,ts,css}'` - tikai definīcijas / admin pārraksti, nav `text-apple-subtle` utt.
- **Risks:** zems; tokeni neizmantoti Tailwind utilītās.
- **Ieteikums:** noņemt no `@theme` vai dokumentēt kā rezervi.
- **Statuss:** ~~droši~~ **atlikts** (solis 3: `@theme` / Tailwind)

### CSS-017

- **Vieta:** `app/globals.css:78-116` `html`/`body` `overflow-x: hidden` + `overflow-x: clip` dubultoti
- **Pierādījums:** abas deklarācijas secīgi tajā pašā blokā; pēdējā (`clip`) uzvar.
- **Risks:** zems; iOS komentārs atsevišķi pārraksta uz `hidden`.
- **Ieteikums:** atstāt vienu semantics-per-media, samazināt konfliktu.
- **Statuss:** lēmums

### CSS-018

- **Vieta:** `app/globals.css:21-22` `--color-provin-green` / `--color-provin-green-dark` alias uz zilo
- **Pierādījums:** nav patērētāju (sk. CSS-016); nosaukums maldinošs.
- **Risks:** zems dokumentācijas līmenī.
- **Ieteikums:** dzēst aliasus kopā ar CSS-016.
- **Statuss:** ~~droši~~ **atlikts** (solis 3: kopā ar CSS-016)

### CSS-019

- **Vieta:** `app/admin/admin-mobile.css:366-373` `.am-topbar-sticky`, `data-stuck`
- **Pierādījums:** `rg 'am-topbar-sticky' --glob '*.tsx'` - 0; `lib/admin-mobile-audit.test.ts` apzināti assertē, ka komponentēs nav.
- **Risks:** zems CSS tilpums; tema failos vēl ir spēkā noteikumi (CSS-020).
- **Ieteikums:** izņemt mirušo sticky bloku un sinhronizēt tēmas.
- **Statuss:** **izpildīts** (solis 2)

### CSS-020

- **Vieta:** `app/admin/admin-iriss-theme.css:251`, `app/admin/admin-ios-theme.css:191` `.am-topbar-sticky` atsauces
- **Pierādījums:** kā CSS-019; komponentēs klase netiek lietota.
- **Risks:** zems.
- **Ieteikums:** dzēst kopā ar CSS-019.
- **Statuss:** **izpildīts** (solis 2)

### CSS-021

- **Vieta:** `app/admin/admin-ios-theme.css:198` `.admin-mobile-nav-title`
- **Pierādījums:** `rg 'admin-mobile-nav-title' .` - tikai šī rinda.
- **Risks:** zems.
- **Ieteikums:** dzēst selektoru.
- **Statuss:** **izpildīts** (solis 3)

### CSS-022

- **Vieta:** `app/admin/admin-motion.css` - `.admin-sheet-opaque` (izmantots) pret citiem sheet selektoriem
- **Pierādījums:** `admin-motion.css` - 4× `!important`; konsistents ar `lib/admin-mobile-audit.test.ts` (opaque sheets). Nav dzēšams; fiksēts kā mazs parāds.
- **Risks:** zems, ja nepalielina specifitāti.
- **Ieteikums:** nākotnē samazināt `!important` caur tokeniem.
- **Statuss:** ne tagad

### CSS-023

- **Vieta:** `app/admin/iriss/iriss-admin.css` - 231× `!important`
- **Pierādījums:** `rg -c '!important' app/admin/iriss/iriss-admin.css`
- **Risks:** augsts kaskādes/debug līmenī; pēdējais uzvar nejauši.
- **Ieteikums:** posmu plāns: tokeni + mazāk `!important` (IRISS admin tikai).
- **Statuss:** lēmums

### CSS-024

- **Vieta:** `app/admin/mobile/pages-glass.css` (137× `!important`) vs `pages-glass-2.css` (36×)
- **Pierādījums:** abi importēti `app/admin/layout.tsx`; pārklājas `.amx-*` ģimene.
- **Risks:** vidējs; grūti paredzēt kaskādi.
- **Ieteikums:** kartēt `.amx` selektorus un sapludināt failus ilgtermiņā.
- **Statuss:** lēmums

### CSS-025

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:11-40` `.pageRoot`, `.pageCanvasTail`
- **Pierādījums:** `rg 'pageRoot|pageCanvasTail'` - 0; `homePageCanvas` aktīvi lietots.
- **Risks:** zems; layout tagad ārā no moduļa.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 3, daļēji: `homePageCanvas` paliek)

### CSS-026

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:381-395` `.inactiveGroup`
- **Pierādījums:** `rg 'inactiveGroup' --glob '*.{tsx,ts}'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst kopā ar saistītajiem bērniem.
- **Statuss:** **izpildīts** (solis 3)

### CSS-027

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:549-809` dīleru inline bloks: `.dealerInlineBrands`, `.dealerInlineBrandCell`, `.dealerUnifiedPanel`, `.dealerFeatureIcon` u.c.
- **Pierādījums:** `rg 'dealerInline|dealerUnified|dealerFeatureIcon' --glob '*.tsx'` - 0; aktīvi lietoti `dealerBrandChip`, `dealerBrandsPopup*` (`DealerHeroBrandChips`, `Tp5DealerBrandsTip`).
- **Risks:** zems; ~400 rindiņas vecais layout.
- **Ieteikums:** dzēst bloku pēc izmēru pārbaudes.
- **Statuss:** **izpildīts** (solis 2)

### CSS-028

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:1141-1342` `.dealerBrandGrid`, `.dealerBrandCheck`, `.dealerBrandWrap`, `.dealerExtraNote`
- **Pierādījums:** `rg 'dealerBrandGrid|dealerBrandCheck|dealerBrandWrap' --glob '*.tsx'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 3)

### CSS-029

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:159-315` `.featureBreakdownCard`, `.tierTabPill`, `.tierNewBadge`, `.catalogNewBadgeHeader`, `.tabStatusBadge`
- **Pierādījums:** `rg 'featureBreakdownCard|tierTabPill|tierNewBadge|tabStatusBadge'` - 0; `catalogPopularBadge*`, `mobileNewBadge` lietoti tp5/B2B.
- **Risks:** zems; vecais tab UI.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 3, daļēji: popular/mobile badge paliek)

### CSS-030

- **Vieta:** `components/test-pricing-5/test-pricing-5.module.css:1843-1853` `.cancelNoteDesktop`, `.bodySection`, `.compactSection`
- **Pierādījums:** `rg 'cancelNoteDesktop|bodySection|compactSection' --glob '*.tsx'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 3)

### CSS-031

- **Vieta:** `components/home/v6/hero-v6.module.css:133` `.incLink`, `:730` `.guaranteeNote`
- **Pierādījums:** `rg 'incLink|guaranteeNote' components/home/v6 --glob '*.tsx'` - 0.
- **Risks:** zems.
- **Ieteikums:** dzēst.
- **Statuss:** **izpildīts** (solis 2)

### CSS-032

- **Vieta:** `app/globals.css:2826-2831` `.b2b-v3` komentārs „Partneriem v3”
- **Pierādījums:** `components/b2b/B2bPartnerHero.tsx` lieto `b2b-v3` - **lietots**; parāds ir nosaukumā „v3”, ne funkcionalitātē.
- **Risks:** zems; dokumentācijas troksnis.
- **Ieteikums:** pārdēvēt klases bez versijas suffix nākotnes refaktorā (ne obligāti tagad).
- **Statuss:** ne tagad

### CSS-033

- **Vieta:** Admin mobile maketu komentāri `v2`/`v3` (`app/admin/mobile/glass.css`, `order-glass.css`, `pages-glass*.css`, `pro-today.css`)
- **Pierādījums:** komentāros „22.11 makets v2/v3”; CSS aktīvi importēts layoutā.
- **Risks:** zems; palīdz orientēties, bet mulsina ar „mirušu versiju”.
- **Ieteikums:** atjaunot komentārus uz faktisko posmu bez v1-v5 atsaucēm.
- **Statuss:** lēmums

### CSS-034

- **Vieta:** `app/admin/iriss/logistika/iriss-logistika.css:1` „Loģistika v4 tokens”
- **Pierādījums:** fails aktīvs; nav atsevišķa v3 CSS faila repo.
- **Risks:** zems.
- **Ieteikums:** tikai dokumentācijas tīrība.
- **Statuss:** ne tagad

### CSS-035

- **Vieta:** Tailwind v4 - nav `tailwind.config.*` safelist / content glob
- **Pierādījums:** `postcss.config.mjs` tikai `@tailwindcss/postcss`; `globals.css` `@import "tailwindcss"`.
- **Risks:** vidējs, ja kāds komponents ģenerē dinamiskas klases no ārpus `className` literal (šobrīd galvenokārt `var(--*)` un moduļi).
- **Ieteikums:** pie dinamiskām utilitātēm izmantot `@source` vai pilnas klases virknes; pārbaudīt build pēc lielām dzēšanām.
- **Statuss:** lēmums

### CSS-036

- **Vieta:** Dublēti deklarāciju bloki starp `app/admin/iriss-tokens.css`, `admin-iriss-theme.css`, `admin-ios-theme.css` (`--color-provin-surface-2`, `--s1`)
- **Pierādījums:** `rg 'color-provin-surface-2' app/admin` - vairākas definīcijas; vērtības atšķiras pēc tēmas (apzināti).
- **Risks:** vidējs, ja kāds izmanto nepareizo scope.
- **Ieteikums:** tokenu koks vienā vietā; tēmas tikai pārraksta.
- **Statuss:** lēmums

### CSS-037

- **Vieta:** `app/globals.css` un `app/admin/iriss-tokens.css` - līdzīga `transform: rotate(90deg)` FAQ/disclosure plusi (automātisks dublikātu skeners)
- **Pierādījums:** identisks property komplekts `.provin-faq-plus::after` un `.iriss-disclosure[open] > summary::before`.
- **Risks:** zems.
- **Ieteikums:** kopīgs mixin/nav neprioritāri.
- **Statuss:** ne tagad

### CSS-038

- **Vieta:** `@keyframes rotateSlow` `globals.css:182` (tikai CSS-004 kontekstā)
- **Pierādījums:** lietots tikai `.hero-speedo-bezel` (CSS-004).
- **Risks:** zems.
- **Ieteikums:** dzēst ar CSS-004.
- **Statuss:** **izpildīts** (solis 2, kopā ar CSS-004)

### CSS-039

- **Vieta:** `@keyframes provin-google-reviews-scroll` u.c. marquee (saistīts ar CSS-015)
- **Pierādījums:** `rg 'provin-google-reviews-scroll' --glob '*.{tsx,css}'` - tikai `globals.css`.
- **Risks:** zems.
- **Ieteikums:** dzēst ar CSS-015.
- **Statuss:** ~~droši~~ **atlikts** (solis 3: kopā ar CSS-015 lēmumu)

### CSS-040

- **Vieta:** `components/promo/black-friday-*.module.css` - sezonāls
- **Pierādījums:** `BlackFridayPromo.tsx`, `BlackFridayB.tsx` importē; **lietots**, bet ārpus galvenā ceļa.
- **Risks:** zems ārpus sezonas.
- **Ieteikums:** atstāt; pēc sezonas izvērtēt arhivēšanu (atsevišķs PR).
- **Statuss:** ne tagad

### CSS-041

- **Vieta:** `app/[locale]/view/n7k4xw9q/azvin.module.css` - demo/slēpts maršruts
- **Pierādījums:** lietots `view/n7k4xw9q/page.tsx` un `components/demo/azvin/*` - nav dzēšams bez maršruta lēmuma.
- **Risks:** zems SEO (`noindex` jāpārbauda lapā).
- **Ieteikums:** atstāt līdz demo maršruta politikai.
- **Statuss:** ne tagad

### CSS-042

- **Vieta:** Visaptverošs automatizēts skenējums (2026-12-04): **422** aizdomīgas moduļu/globālās klases visā repo (ieskaitot miniatūru CSS, admin moduļus, false positive risku).
- **Pierādījums:** iekšējs skripts + `rg` izlase; pilns saraksts nav iekļauts šajā solī.
- **Risks:** mainīgs.
- **Ieteikums:** solis 2 - prioritizēt pēc CSS-001..041 un admin mobile kartēšanas.
- **Statuss:** lēmums

---

## Nākamais solis (ārpus šī PR)

1. Apstiprināt CSS-008, CSS-015, CSS-024 ar Nilu/dizainu.
2. Dzēšanas PR pa zonām: `globals` legacy home → tp5 dealer bloks → admin sticky.
3. Pēc katras zonas: vizuāla regresija (mājas v6, `/partneriem`, admin mobile `<768px`).

Saistība ar testiem: `lib/dead-css-audit.test.ts` un `DEAD_CSS_KNOWN_DEBT_COUNT`.