# Pārlūka drukas audits

Datums: 2025-12-04 (1.-2. solis). Apjoms: **tikai** pārlūka `Ctrl/⌘+P` un `window.print()` web lapās PROVIN / IRISS / B2B. **PDF ģenerēšanas kods nav mainīts** (Playwright/servera PDF, `renderReportPdfOnServer` u.tml. šeit tikai pieminēti kā alternatīva).

Metode: statiska koda pārbaude (`@media print`, `noprint`/`no-print`, `window.print()`, `position: fixed|sticky`, `overflow`, fona krāsas). Nav veikta reāla tīkla izsaukumu, maksas avotu, CSDD, Dropbox vai Stripe integrāciju pārbaude. Nav pārlūka manuālās drukas (atbilst `no-agent-browser-popup`).

## Statuss (2025-12-04, 2. solis)

| | Skaits |
| --- | --- |
| Kopā PRINT-ID | 20 |
| **ATTRISINĀTS** (tikai `@media print`, ekrāns nemainās) | 10 |
| **ATKLĀTS** (`PRINT_KNOWN_DEBT_COUNT`, lēmums Claude/Nils) | 10 |

**2. solī pievienots:** `app/globals.css` (overflow + cookie/WhatsApp), `app/admin/admin-print.css`, `piedavajumi.css` (PD preview/FAB), `lib/generate-invoice-html.ts` (thead/break-inside).

## Kur lietotāji faktiski drukā

| Scenārijs | Ceļš / avots | Drukas mehānisms | `@media print` / izolācija |
| --- | --- | --- | --- |
| PRO atskaite (operators) | `OrderDetailWorkspace` → ģenerēts HTML logs | `w.print()` ~5858 | Jā - `lib/client-report-html.ts` ~4761, `no-print` chrome |
| PRO «Drukājamā versija» | Tas pats + `printInk: true` | `w.print()` | + `lib/client-report-print-ink-css.ts` |
| PRO konsultācija (SELECT) | `select-consultation-report-html.ts` | `onclick="window.print()"` ~295 | Atkarīgs no apvalka CSS |
| IRISS piedāvājums PDF | `/admin/iriss/piedavajumi/[id]/pdf` | `PdPrintTrigger` | Jā - `.pdc-print` + `visibility` triks `piedavajumi.css` ~1184 |
| IRISS piedāvājuma priekšskatījums | `.../skats` | Ctrl+P | Jā - preview josla slēpta drukā (2. solis) |
| IRISS piedāvājumu redaktors | `.../[id]` (`.pdv`) | Ctrl+P reti | Jā - FAB/apakšējā josla slēpta drukā (2. solis) |
| IRISS Autoparks A4 | `.../cenu-lapa?print=1`, `PrintA4Button` | iframe / `?autoprint=1` | Jā - `autoparks-v2.css` ~2312-2350 |
| IRISS servisa lapa | `AutoparksV2ServisaLapa` | `window.print()` | Jā - `autoparks-v2.css` ~5076 (`:has(.ap2-svl-root)`) |
| IRISS loģistika karte | `IrissLogistikaClient` | Tikai ar pogām + `window.print()` | Jā, bet **tikai** ar `iriss-log-printing` |
| Rēķina HTML | `GET /api/admin/invoice/[sessionId]` | Ctrl+P | Jā - thead + break-inside (2. solis) |
| B2B rēķins partnerim | `GET /api/partner/invoice/...` (PDF, ne HTML druka) | Lejupielāde | Nav web drukas |
| Klienta atskaites saite | `/lv/atskaite/<token>` | Parasti PDF lejupielāde | Nav `@media print` |
| IRISS `/p/`, `/a/` | Publiskā klienta skats | Reti Ctrl+P | Nav `@media print` |
| B2B partnera konts | `/[locale]/partneriem/konts/*` | Reti | Nav |
| Pavadzīmes admin | Formas, CSDD UI | Nav īpaša drukas skata | Nav |

## Labā prakse (bez parāda)

- **Piedāvājuma PDF lapa**: `body * { visibility: hidden }` + `.pdc-print` redzams (`piedavajumi.css` ~1184).
- **Autoparks A4**: `ap2-noprint`, `position: fixed` drukas lapai (FABLE F4), iOS `autoprint` + `AutoPrint` (`PrintButton.tsx`).
- **Loģistika**: `isolateElementForPrint`, `html.iriss-log-printing`, A4 landscape `@page` (`iriss-logistika.css` ~1068).
- **Klienta atskaites HTML**: slēpts chrome, `print-color-adjust: exact`, `break-inside: avoid` paneļiem (`client-report-html.ts` ~4761).
- **Klienta saites apvalks**: bez Header/Cookie/WhatsApp (`klienta-atskaite/layout.tsx` ~20).

## Atradumi

Formāts: **ID** | statuss | fails:rinda | scenārijs | risks | ieteikums

### PRINT-001

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/globals.css` (@media print)
- **Scenārijs**: Ctrl+P publiskajā vietnē.
- **Risks**: `overflow-x: hidden|clip` drukā var nogriezt platus saturus.
- **Ieteikums**: `@media print` atbrīvot overflow dokumenta saknei.

### PRINT-002

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: `app/globals.css:29-61`
- **Scenārijs**: Ctrl+P tumšās tēmas lapās.
- **Risks**: Tumšs fons / gaišs teksts drukā nelasāmi.
- **Ieteikums**: Drukā piespiedu gaišs fons.
- **Lēmums**: Claude/Nils

### PRINT-003

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/admin/admin-print.css`
- **Scenārijs**: Ctrl+P jebkurā admin lapā.
- **Risks**: Nav kopēja admin print CSS.
- **Ieteikums**: Kopējs `@media print` admin čaulai.

### PRINT-004

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/admin/admin-print.css` (`[data-admin-bg-jobs]`)
- **Scenārijs**: Druka ar fona darbu banneri.
- **Risks**: Fixed bloks pārklāj saturu.
- **Ieteikums**: Slēpt drukā.

### PRINT-005

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/admin/admin-print.css`
- **Scenārijs**: Ctrl+P pasūtījuma skatā (desktop).
- **Risks**: Sticky soļu josla atkārtojas.
- **Ieteikums**: Slēpt drukā.

### PRINT-006

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/admin/admin-print.css` (`[data-order-pdf-bar]`)
- **Scenārijs**: Ctrl+P ar PDF joslu.
- **Risks**: Fixed apakšējā josla drukā.
- **Ieteikums**: Slēpt `[data-order-pdf-bar]` drukā.

### PRINT-007

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: `components/admin/OrderDetailWorkspace.tsx:5843-5858`
- **Scenārijs**: Ģenerēta atskaite + `window.print()`.
- **Risks**: Safari pievieno URL/datuma galveni; atšķiras no servera PDF.
- **Ieteikums**: Telefonā servera PDF; dokumentēt ierobežojumu.
- **Lēmums**: Claude/Nils

### PRINT-008

- **Statuss**: ATKLĀTS (lēmums Claude/Nils; plūsma nemainīta)
- **Fails:rinda**: `components/admin/iriss-logistika/IrissLogistikaClient.tsx:715-815`
- **Scenārijs**: Ctrl+P loģistikā bez drukas pogas.
- **Risks**: Netiek ieslēgts `iriss-log-printing`.
- **Ieteikums**: `beforeprint` vai UI brīdinājums.
- **Lēmums**: Claude/Nils

### PRINT-009

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: `components/admin/iriss-logistika/IrissLogistikaClient.tsx:809-815`
- **Scenārijs**: «Drukāt karte».
- **Risks**: POST uz `/api/admin/iriss/logistika/print` saistīts ar druku.
- **Ieteikums**: Apsvērt atdalīšanu no `window.print()`.
- **Lēmums**: Claude/Nils

### PRINT-010

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `components/iriss-piedavajumi/piedavajumi.css`
- **Scenārijs**: Priekšskatījuma druka.
- **Risks**: Preview josla nonāk uz papīra.
- **Ieteikums**: `pdc-noprint` / `@media print`.

### PRINT-011

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `components/iriss-piedavajumi/piedavajumi.css`
- **Scenārijs**: Mobilais redaktors Ctrl+P.
- **Risks**: FAB un apakšējā josla fixed.
- **Ieteikums**: Slēpt drukā vai drukāt tikai `/pdf`.

### PRINT-012

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `lib/generate-invoice-html.ts:267+`
- **Scenārijs**: Admin rēķina HTML.
- **Risks**: Minimāls print CSS, tabulu lūzumi.
- **Ieteikums**: `@page`, `thead` atkārtošana.

### PRINT-013

- **Statuss**: ATKLĀTS (lēmums Claude/Nils; krāsas)
- **Fails:rinda**: `lib/invoice-download-unauthorized.ts:73-75`
- **Scenārijs**: Neautorizēts rēķina HTML.
- **Risks**: Tumšs fons drukā.
- **Ieteikums**: Gaišs `@media print` body.

### PRINT-014

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: `components/client-report-link/ClientReportLinkView.tsx:14-22`
- **Scenārijs**: Klienta saites lapa Ctrl+P.
- **Risks**: Nav drukas optimizācijas (paredzēta PDF lejupielāde).
- **Ieteikums**: Dokumentēt vai pievienot vieglu print CSS.
- **Lēmums**: Claude/Nils

### PRINT-015

- **Statuss**: ATKLĀTS (lēmums Claude/Nils; kontrasts)
- **Fails:rinda**: `lib/client-report-html.ts:3551-3555`
- **Scenārijs**: Atskaite bez `printInk`.
- **Risks**: Pelēks teksts uz printera.
- **Ieteikums**: Noklusēt `printInk` drukai.
- **Lēmums**: Claude/Nils

### PRINT-016

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/globals.css` (@media print)
- **Scenārijs**: Ctrl+P publiskajā vietnē.
- **Risks**: Cookie panelis fixed, drukā redzams.
- **Ieteikums**: `display: none` drukā.

### PRINT-017

- **Statuss**: ATTRISINĀTS (2. solis)
- **Fails:rinda**: `app/globals.css` (@media print)
- **Scenārijs**: Ctrl+P ar WhatsApp joslu.
- **Risks**: Fixed UI pārklāj saturu.
- **Ieteikums**: Slēpt drukā globāli.

### PRINT-018

- **Statuss**: ATKLĀTS (lēmums Claude/Nils; krāsas)
- **Fails:rinda**: `app/[locale]/partneriem/konts/layout.tsx:29-34`
- **Scenārijs**: B2B konts Ctrl+P.
- **Risks**: Tumšs layouts drukā.
- **Ieteikums**: B2B `@media print` gaišs režīms.
- **Lēmums**: Claude/Nils

### PRINT-019

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: (projekts) -
- **Scenārijs**: Saites drukā.
- **Risks**: Nav URL paplašinājumu politikas; pārlūks var drukāt garus URL.
- **Ieteikums**: Definēt drukas saites politiku.
- **Lēmums**: Claude/Nils

### PRINT-020

- **Statuss**: ATKLĀTS (lēmums Claude/Nils)
- **Fails:rinda**: `app/p/layout.tsx:20-26` ( arī `/a/`)
- **Scenārijs**: IRISS publiskās lapas Ctrl+P.
- **Risks**: Nav print CSS; iespējami fixed modāļi.
- **Ieteikums**: IRISS publiskais `@media print`.
- **Lēmums**: Claude/Nils

## `window.print()` kopsavilkums

| Vieta | Piezīme |
| --- | --- |
| `OrderDetailWorkspace.tsx` ~5858, ~6029 | Jauns logs ar ģenerētu HTML |
| `ConsultationDetailWorkspace.tsx` ~462 | Konsultācijas atskaite |
| `PdPrintTrigger.tsx` ~11 | IRISS PD PDF lapa |
| `IrissLogistikaClient.tsx` ~815 | Pēc kartes sagatavošanas |
| `PrintButton.tsx` / `AutoPrint` | Autoparks; iOS Safari → `?autoprint=1` |
| `client-report-html.ts` ~5574 | Poga ģenerētajā atskaitē |
| `select-consultation-report-html.ts` ~295 | SELECT konsultācija |

**iOS Safari**: iframe `contentWindow.print()` nav uzticams (`PrintButton.tsx` ~67); servisa lapai fiksēti mm izmēri un `min-height: 0` drukā (`autoparks-v2.css` ~5091). **Pārlūka galvene/kājene** (URL, datums) nav noņemama tikai ar CSS (PRINT-007).

## PDF (tikai konteksts)

- Operators telefonā: prioritāte **servera PDF**, ne Safari druka (`OrderDetailWorkspace.tsx` ~5810).
- B2B/partnera rēķini: PDF API, ne HTML print.
- Playwright PDF šeit **nemainīts** un nav auditēts šajā solī.

## Nākamais solis (3. solis / PR turpinājums)

1. Lēmumi Claude/Nils: PRINT-002, 007, 008-009, 013-015, 018-020.
2. Implementēt atlikušos parādus (`lib/print-audit-debts.ts` → `it.todo` pārvērst par testiem).
3. Manuāla pārbaude: Chrome, Safari iOS, A4, melnbalta printeris.

Kods: `lib/print-audit.test.ts` (`PRINT_KNOWN_DEBT_COUNT = 10`).