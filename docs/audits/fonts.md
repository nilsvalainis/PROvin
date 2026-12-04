# Fontu ielāde un diakritika (audits)

Datums: 2026-12-04. Atjaunināts: 2026-12-04 (2. solis drošie labojumi). Apjoms: PROVIN publiskā vietne, admin, IRISS, B2B (`/b`, `/[locale]/partneriem`, `embed/provin-business.js`), klienta saites (`/s`, `/klienta-atskaite`), e-pastu HTML. PDF ģenerācijas kods (`lib/report-pdf-server.ts`, `embedReportInterFonts`) **nav mainīts**.

`FONTS_KNOWN_DEBT_COUNT`: **4** (`FONT-001`, `FONT-002`, `FONT-004`, `FONT-009`).

## Kopsavilkums (pēc 2. solī)

| Joma | Inter / latviešu | Kirilica (RU B2B) | Google Fonts (GDPR) |
| --- | --- | --- | --- |
| Saknes `RootHtml` | `latin` + `latin-ext` + `cyrillic`, `swap`, `adjustFontFallback` | Bez `cyrillic-ext` (FONT-009) | Nē |
| Web atskaišu HTML + admin iframe | `lib/web-inter-fonts.ts` → `/fonts/report-inter/*.woff2` | Ietver `cyrillic` apakškopas pilnā dokumentā | Nē |
| Partneru embed poga | Self-host `inter-latin` + `inter-latin-ext` (600/800 caur mainīgo fontu) | Nav vajadzīgs | Nē |
| E-pasti | `EMAIL_FONT` + Google `<link>` (apzināti atstāts) | Tāpat | Jā (FONT-004) |
| IRISS `/p`, `/a` | Bez Inter (FONT-001) | Nav | Nē |
| PDF | Iegults `public/fonts/report-inter` | `latin-ext` + kirilica | Noņemts ģenerēšanā |

## Pozitīvie atradumi

| ID | Vieta | Kas ir kārtībā |
| --- | --- | --- |
| FONT-OK-01 | `components/RootHtml.tsx:12-17` | Inter: `latin`, `latin-ext`, `cyrillic`; `display: swap`; `adjustFontFallback`. |
| FONT-OK-02 | `app/globals.css:3-5` | `font-sans` → `var(--font-inter)` + sistēmas rezerve. |
| FONT-OK-03 | Admin / locale / B2B izkārtojumi | Lieto `RootHtml`. |
| FONT-OK-04 | `components/admin/iriss-lv-dealer-plate-font.ts` | Barlow Condensed ar `latin-ext`. |
| FONT-OK-05 | `lib/web-inter-fonts.ts` | Kopīgs self-host Inter pārlūka HTML (variable WOFF2, `font-display: swap`). |

## Atrisināts 2. solī (bez redzama izskata maiņas)

| ID | Statuss | Izmaiņa |
| --- | --- | --- |
| FONT-003 | Atrisināts | Dzēsts neizmantotais `components/admin/iriss-lv-transit-plate-font.ts`. |
| FONT-005 | Atrisināts | `public/embed/provin-business.js` injicē `@font-face` no `ORIGIN/fonts/report-inter/` (latin + latin-ext). |
| FONT-006 | Atrisināts | `components/admin/UnifiedMileageIframe.tsx` lieto `reportInterWebFontHeadFragment()`. |
| FONT-007 | Atrisināts | `lib/client-report-html.ts` aizvietots Google `<link>` ar self-host; PDF joprojām iegulst base64 caur `embedReportInterFonts` (CSS ar `/fonts/` URL PDF renderī ignorē CSP dēļ). |
| FONT-008 | Atrisināts | `lib/select-consultation-report-html.ts` tā pati self-host galva. |
| FONT-010 | Atrisināts (pārbaude) | `EMAIL_FONT` un `html-templates` CTA satur `sans-serif` rezervi; e-pasta izskats nemainīts. |

## Atlikušie parādi

### FONT-001 (atlikts, lēmums Claude/Nils)

- **Vieta:** `app/p/layout.tsx:20-26`, `app/a/layout.tsx:20-26`
- **Scenārijs:** `/p`, `/a` bez `RootHtml`; `--font-inter` nav.
- **Risks:** Nav zīmola Inter, iespējama metriku atšķirība.
- **Ieteikums:** Pievienot `RootHtml` vai lokalizētu `next/font`.

### FONT-002 (atlikts, lēmums Claude/Nils)

- **Vieta:** `components/admin/LvDealerPlate.tsx:65-95`
- **Scenārijs:** SVG `"Barlow Condensed"` vs `next/font` ģenerētais `@font-face` vārds.
- **Risks:** Iespējams Arial Narrow uz plāksnēm.
- **Ieteikums:** Saistīt ar `irissLvDealerPlateFont.style.fontFamily` vai atteikties no Barlow ielādes.

### FONT-004 (atlikts, lēmums Claude/Nils)

- **Vieta:** `lib/email/email-layout.ts:375`
- **Scenārijs:** E-pastos Google Fonts `<link>` apzināti **atstāts** (izskata maiņa nav atļauta šajā solī).
- **Risks:** GDPR / trešā puse pie atvēršanas.
- **Pārbaude 2. solī:** `EMAIL_FONT` beidzas ar `sans-serif`; tests `lib/fonts-audit.test.ts`.

### FONT-009 (atlikts, lēmums Claude/Nils)

- **Vieta:** `components/RootHtml.tsx:13`
- **Scenārijs:** Nav `cyrillic-ext` publiskajam `ru`.
- **Ieteikums:** Pievienot apakškopu, ja RU saturā vajag paplašināto kirilicu.

## PDF fonti (tikai dokumentācija)

| Vieta | Saturs |
| --- | --- |
| `lib/report-pdf-fonts.ts` | `latin-ext`, `cyrillic`, `cyrillic-ext` unicode-range |
| `lib/report-pdf-server.ts` | `font-src data:`; tikai iegulti WOFF2 PDF renderī |
| `lib/iriss-pasutijums-pdf-html.ts` | Vēl satur Google saiti HTML šablonā; PDF maršruts aizvieto (nav mainīts šajā solī) |

## Papildu novērojumi

| Temats | Piezīme |
| --- | --- |
| CSP | `lib/csp.ts` joprojām atļauj Google Fonts (e-pasti, admin HTML, report-only). |
| Maketi | `social-banner/`, `scripts/*.html` - ārpus apjoma; fixtures ar Google Fonts. |

## Nākamais solis

- Tikai pēc **lēmums Claude/Nils** par FONT-001, FONT-002, FONT-004, FONT-009.
- Pēc labojumiem: atjaunināt `lib/fonts-audit-debts.ts` un noņemt atbilstošos `it.todo`.