# Admin navigācijas un cilnes virsrakstu audits

Datums: 2025-12-04. Apjoms: PROVIN un IRISS admin panelis (desktop + mobilais čaulas loģika). **Nav** PDF koda, **nav** publisko lapu SEO (`metadata` mājas lapām jau auditēts atsevišķi). **Nav** dublējums ar URL stāvokļa (#1733), scroll (#1765) un a11y auditu.

Metode: statiska koda pārbaude un 2. solī drošie labojumi (`app/admin/**`, `lib/admin-page-titles.ts`, `lib/admin-mobile-back.ts`, `AdminSidebar`, `AdminMobileChrome`).

Šablons atbilstībai:

- **PRO** admin: cilnes virsraksts latviski, vēlams `… | PROVIN` (vai apstiprināts PRO apakšbrands).
- **IRISS** admin: `… | IRISS`.
- **B2B** (partneri, rēķini, demo): audits prasa zīmolu **PROVIN**.
- Detaļu lapās: identifikators cilnē (pasūtījuma ID fragments, VIN, numurzīme piemēram `ZZ999-9`, PD numurs).
- «Atpakaļ» uz pareizo sarakstu, ne tikai `router.back()` jaunā cilnē.
- Aktīvā sānjoslas vienība apakšmaršrutos.
- Sānjoslas `href` ved uz esošām lapām vai dokumentētiem redirect.

Vitest: `lib/admin-navigation-audit.test.ts`, `lib/admin-page-titles.test.ts`, `lib/admin-mobile-back.test.ts`. Reģistrs: `lib/admin-navigation-audit.ts` (`ADMIN_NAVIGATION_DEBT`, `ADMIN_NAVIGATION_KNOWN_DEBT_COUNT` = **5** atvērtie lēmumi).

---

## 2. solis (drošie labojumi, PR #1770)

**Salabots:**

| ID | Kas |
|----|-----|
| NAV-001 | `dashboard` - `Pasūtījumi \| PROVIN` |
| NAV-002 | PRO pasūtījums - `generateMetadata` (VIN/session fragments) |
| NAV-003..004 | IRISS pasūtījumi saraksts + redaktors - metadata |
| NAV-005 | Radars saraksts, jauns, detaļa - metadata |
| NAV-006 | Sludinājumi - metadata |
| NAV-009 | Pavadzīmes - `\| IRISS` |
| NAV-011 | PD detaļa - `generateMetadata` ar PD numuru |
| NAV-012 | Autoparks v2 kabinets - numurzīme/VIN metadata |
| NAV-014 | IRISS loading atpakaļ - `irissAdminParentBackHref` |
| NAV-015 (daļa) | `AdminMobileBackRow` - `history.back` tikai ar admin referrer |
| NAV-016 | `PRO_MOBILE_BACK_PATHS` + izsolu arhīvs + ātrās vērtēšanas saraksts |
| NAV-017 | Statistika sidebar match iekļauj `pretrunu-statistika` |
| NAV-018 | Noņemts miris `IrissAdminSidebarNav.tsx` |
| NAV-020 | Ātrās vērtēšanas detaļa - `generateMetadata` |

**Atvērti (lēmums Claude/Nils):** NAV-007, NAV-008, NAV-010, NAV-013, NAV-019.

---

## Parādi (vēl atvērti)

| ID | Fails:rinda | Problēma | Ietekme | Ieteikums | Risinājums |
|----|-------------|----------|---------|-----------|------------|
| NAV-007 | `app/admin/(dashboard)/izmaksas/page.tsx:6` | Daudzām PRO lapām title bez `\| PROVIN`. | Neatbilst PRO zīmola šablonam. | Vienots `… \| PROVIN`. | lēmums Claude/Nils |
| NAV-008 | `app/admin/(dashboard)/partneri/page.tsx:10` | B2B lapas bez PROVIN. | B2B audits prasa PROVIN. | `Partneri \| PROVIN` u.c. | lēmums Claude/Nils |
| NAV-010 | `app/admin/iriss/layout.tsx:19` | Layout title secība vs lapas. | Šablons nav vienots. | Saskaņot layout. | lēmums Claude/Nils |
| NAV-013 | `components/admin/mobile/AdminMobileChrome.tsx:52` | IRISS TopBar noklusējuma atpakaļ uz `/admin/iriss`. | Ne uz sadaļas sarakstu. | Prefiksa karte vai obligāts `backHref`. | lēmums Claude/Nils |
| NAV-019 | `app/admin/(dashboard)/konsultacijas/page.tsx:1` | Nav sānjoslā; bez page metadata. | Tikai caur saiti. | Izvēlne / metadata. | lēmums Claude/Nils |

### Citi novērojumi (bez NAV ID)

- `app/admin/login/page.tsx` - nav `metadata`.
- `app/admin/(dashboard)/commission-invoice/[invoiceId]/page.tsx` - nav title ar rēķina numuru.
- `app/admin/vin-scan/page.tsx` - `Ātrā pārbaude` bez `\| PROVIN` (lēmums kopā ar NAV-007).
- `docs/admin-button-inventory.md` - dokumentācijā `/admin/pasutijumi` (reāli `/admin/dashboard`).

---

## NAV-OK (konstatēta kārtība)

| Apgabals | Pierādījums |
|----------|-------------|
| Sānjoslas `href` | Visi `ADMIN_NAV_GROUPS` item `href` ir ar `app/admin/**/page.tsx` vai zināms redirect. Vitest guard. |
| PKD vecais maršruts | `next.config.ts` redirect uz `/admin/commission-invoice`. |
| PRO dīlera dati | `/admin/dilera-dati` pāradresē uz `/admin/vin-scan`. |
| PRO pasūtījuma atpakaļ | Mobile un desktop uz `/admin/dashboard`. |
| IRISS pasūtījuma redaktors | `mobileBackHref` un desktop uz `/admin/iriss/pasutijumi`. |
| B2B partnera atpakaļ | `AdminB2bPartnerBackLink` uz `/admin/partneri`. |
| Pretrunu statistika | Desktop atpakaļ uz statistiku; sidebar Statistika aktīva. |
| Apakšmaršruti partneri / blogs / autoparks | Sidebar `match` sedz apakšmaršrutus. |
| Staff lomas | `staffNavSections` + middleware. |
| `/admin` indekss | Redirect pēc `admin_ws`. |

---

## Nākamais solis

Lēmumu punkti (PRO/B2B title masveids, IRISS layout title, IRISS TopBar atpakaļ politika, konsultācijas izvēlnē) un pēc tam noņemt atlikušos `it.todo`.