# Admin navigācijas un cilnes virsrakstu audits

Datums: 2025-12-04. Apjoms: PROVIN un IRISS admin panelis (desktop + mobilais čaulas loģika). **Nav** PDF koda, **nav** publisko lapu SEO (`metadata` mājas lapām jau auditēts atsevišķi). **Nav** dublējums ar URL stāvokļa (#1733), scroll (#1765) un a11y auditu.

Metode: statiska koda pārbaude (`app/admin/**`, `components/admin/AdminSidebar.tsx`, `AdminMobileChrome.tsx`, `lib/admin-mobile-shell.ts`, `lib/staff-roles.ts`, `next.config.ts` redirecti). Nav reāla tīkla, nav browser testu šajā solī.

Šablons atbilstībai:

- **PRO** admin: cilnes virsraksts latviski, vēlams `… | PROVIN` (vai apstiprināts PRO apakšbrands).
- **IRISS** admin: `… | IRISS`.
- **B2B** (partneri, rēķini, demo): audits prasa zīmolu **PROVIN**.
- Detaļu lapās: identifikators cilnē (pasūtījuma ID fragments, VIN, numurzīme piemēram `ZZ999-9`, PD numurs).
- «Atpakaļ» uz pareizo sarakstu, ne tikai `router.back()` jaunā cilnē.
- Aktīvā sānjoslas vienība apakšmaršrutos.
- Sānjoslas `href` ved uz esošām lapām vai dokumentētiem redirect.

Vitest: `lib/admin-navigation-audit.test.ts` (guard testi + `it.todo` katram parādam). Reģistrs kodā: `lib/admin-navigation-audit.ts` (`ADMIN_NAVIGATION_DEBT`, `ADMIN_NAVIGATION_KNOWN_DEBT_COUNT`).

---

## Parādi (NAV-001 .. NAV-020)

| ID | Fails:rinda | Problēma | Ietekme | Ieteikums | Risinājums |
|----|-------------|----------|---------|-----------|------------|
| NAV-001 | `app/admin/(dashboard)/dashboard/page.tsx:1` | Nav `metadata.title`; manto `Administrēšana \| PROVIN`. | PRO pasūtījumu saraksts nav unikāls cilnē. | `Pasūtījumi \| PROVIN`. | drošs |
| NAV-002 | `app/admin/(dashboard)/orders/[sessionId]/page.tsx:1` | Nav `generateMetadata` ar ID/VIN. | Vairāki pasūtījumi vienādas cilnēs. | Īss sesijas/VIN fragments + PROVIN. | drošs |
| NAV-003 | `app/admin/iriss/pasutijumi/page.tsx:1` | Nav lapas metadata. | Manto vispārīgo IRISS layout title. | `Pasūtījumi \| IRISS`. | drošs |
| NAV-004 | `app/admin/iriss/pasutijumi/[id]/page.tsx:1` | Nav dinamiska title. | Vairāki IRISS redaktori vienādas cilnēs. | Marka/klients/ID. | drošs |
| NAV-005 | `app/admin/iriss/scan/page.tsx:1` | Radara maršruti bez atsevišķa title (arī `new`, `[id]`). | Radars nav atšķirams. | `Radars \| IRISS` + detaļai ID. | drošs |
| NAV-006 | `app/admin/iriss/sludinajumi/page.tsx:1` | Nav metadata. | Sludinājumi bez nosaukuma cilnē. | `Sludinājumi \| IRISS`. | drošs |
| NAV-007 | `app/admin/(dashboard)/izmaksas/page.tsx:6` | Daudzām PRO lapām title bez `\| PROVIN`. | Neatbilst PRO zīmola šablonam. | Vienots `… \| PROVIN`. | lēmums Claude/Nils |
| NAV-008 | `app/admin/(dashboard)/partneri/page.tsx:10` | B2B lapas bez PROVIN (Partneri, Rēķini, B2B statistika). | B2B audits prasa PROVIN. | `Partneri \| PROVIN` u.c. | lēmums Claude/Nils |
| NAV-009 | `app/admin/iriss/pavadzimes/page.tsx:8` | `Pavadzīmes` bez `\| IRISS`. | Nekonsekvents IRISS formats. | `Pavadzīmes \| IRISS`. | drošs |
| NAV-010 | `app/admin/iriss/layout.tsx:19` | Layout `IRISS \| Administrēšana` vs lapas `X \| IRISS`. | Šablona secība nav vienota. | Saskaņot vai dokumentēt. | lēmums Claude/Nils |
| NAV-011 | `app/admin/iriss/piedavajumi/[id]/page.tsx:13` | Statisks «Piedāvājums» bez PD numura. | Vairāki PD vienādas cilnēs. | `generateMetadata` ar numuru. | drošs |
| NAV-012 | `app/admin/iriss/autoparks-v2/[id]/page.tsx:18` | «Auto kabinets» bez numura/VIN. | Kabineti nav atšķirami. | Numurzīme vai VIN fragments. | drošs |
| NAV-013 | `components/admin/mobile/AdminMobileChrome.tsx:52` | IRISS `defaultBackHref` = `/admin/iriss`. | Atpakaļ uz izvēlni, ne sadaļas sarakstu (kur nav explicit `backHref`). | Prefiksa mape vai obligāts `backHref`. | lēmums Claude/Nils |
| NAV-014 | `components/admin/IrissRouteLoadingBack.tsx:13` | Loading atpakaļ uz `/admin/iriss`. | Kā NAV-013 ielādes laikā. | Vecāks saraksts no `pathname`. | drošs |
| NAV-015 | `components/admin/mobile/AdminMobileChrome.tsx:160` | `AdminMobileBackRow` lieto `router.back()`. | Jauna cilne var izmest no admin. | Prioritāte fiksētam `fallbackHref`. | lēmums Claude/Nils |
| NAV-016 | `lib/admin-mobile-shell.ts:93` | `PRO_MOBILE_BACK_PATHS` bez izsoļu arhīva un ātrajām vērtējumiem. | Mobilajā nav čaulas «Atpakaļ». | Pievienot maršrutus vai lapu galvenes. | drošs |
| NAV-017 | `app/admin/(dashboard)/pretrunu-statistika/page.tsx:7` | Nav atbilstošs `AdminSidebar` `match`. | Sānjoslā nekas nav aktīvs. | Paplašināt Statistika match vai jauns punkts. | lēmums Claude/Nils |
| NAV-018 | `components/admin/IrissAdminSidebarNav.tsx:38` | Novecojis nav ar `/admin/iriss/autoparks`; UI neimportē. | Mulinošs mantojums. | Dzēst vai atjaunināt uz v2. | drošs |
| NAV-019 | `app/admin/(dashboard)/konsultacijas/page.tsx:1` | Nav sānjoslā (apzināti), bet ir mobilā saite no PRO sākuma. | Atklājams tikai caur saiti/meklēšanu; bez page metadata. | Lēmums par izvēlni un title. | lēmums Claude/Nils |
| NAV-020 | `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx:1` | Detaļa bez metadata ar ID/VIN. | Vairāki peek vienādas cilnēs. | `generateMetadata` ar VIN/ID. | drošs |

Citi novērojumi (bez atsevišķa NAV ID šajā solī):

- `app/admin/login/page.tsx` - nav `metadata` (`Pieteikšanās \| PROVIN`).
- `app/admin/(dashboard)/commission-invoice/[invoiceId]/page.tsx` - nav title ar rēķina numuru.
- `app/admin/iriss/autoparks/page.tsx` un `autoparks-v2/page.tsx` - abi `Autoparks \| IRISS` (v1 redirect uz v2).
- `app/admin/vin-scan/page.tsx` - title `Ātrā pārbaude` (konstants `ATRA_TITLE`), bez PROVIN; izvēlnē tas pats nosaukums.
- `app/admin/iriss/atskaite/page.tsx` - lapa eksistē, sānjoslā paslēpta (apzināti); staff ar `atskaite` sadaļu var atvērt URL.
- `docs/admin-button-inventory.md` min `/admin/pasutijumi` - dokumentācijas kļūda; reālais maršruts `/admin/dashboard`.

---

## NAV-OK (konstatēta kārtība)

| Apgabals | Pierādījums |
|----------|-------------|
| Sānjoslas `href` | Visi `ADMIN_NAV_GROUPS` item `href` ir ar `app/admin/**/page.tsx` vai zināms redirect (`/admin/pkd-rekins` → `commission-invoice`). Vitest guard. |
| PKD vecais maršruts | `next.config.ts` redirect uz `/admin/commission-invoice`. |
| PRO dīlera dati | `/admin/dilera-dati` pāradresē uz `/admin/vin-scan` (`atraHrefFromDealerParams`). |
| PRO pasūtījuma atpakaļ (mobilis) | `OrderDetailWorkspace` `backHref="/admin/dashboard"`. |
| PRO pasūtījuma atpakaļ (desktop) | `AdminOrderDetailView` saite uz `/admin/dashboard`. |
| IRISS pasūtījuma redaktors | `IrissPasutijumsEditor` `mobileBackHref` un desktop saite uz `/admin/iriss/pasutijumi`. |
| B2B partnera detaļa | `AdminB2bPartnerBackLink` uz `/admin/partneri`. |
| B2B statistika | Desktop «Atpakaļ uz partneriem» uz `/admin/partneri`. |
| Pretrunu statistika | Desktop «Atpakaļ uz statistiku» uz `/admin/statistika`. |
| Apakšmaršruti partneri | `starts("/admin/partneri")` izceļ Partneri arī `…/pieteikumi`, `…/statistika`, `[id]`. |
| Apakšmaršruti blogs | `starts("/admin/blogs")` izceļ Blogs arī `[slug]`. |
| Apakšmaršruti pasūtījumi PRO | `SAKUMS.match` iekļauj `/admin/orders/…` un `/admin/dashboard`. |
| Apakšmaršruti autoparks IRISS | `starts("/admin/iriss/autoparks")` sedz arī `autoparks-v2`. |
| Staff lomas | Navigācija tikai caur `staffNavSections` (paslēpts `atskaite` izvēlnē; `ap_summas` bez lapas). Middleware/ `staff-roles` karte lapām. |
| Waybill-only partneris | `/admin/iriss/pavadzimes` redirect uz `/admin/iriss` ja tikai `pavadzimes` sadaļa. |
| `/admin` indekss | Redirect pēc `admin_ws` sīkdatnes uz PRO dashboard vai IRISS sākumu. |
| Miris IRISS sidebar | `IrissAdminSidebarNav` nav importēts `AdminShell` / `IrissStaffAppShell` (vitest). |

---

## Nākamais solis (ārpus šī PR)

1. Drošie NAV punkti: metadata un `generateMetadata` bez UI izmaiņām.
2. Lēmumu punkti: PRO/B2B title šablons, IRISS atpakaļ noklusējums, `router.back` politika, konsultācijas izvēlnē, pretrunu statistika izvēlnē.
3. Pēc labojumiem: noņemt atbilstošos `it.todo` un samazināt `ADMIN_NAVIGATION_KNOWN_DEBT_COUNT`.