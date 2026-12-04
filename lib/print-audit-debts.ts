/**
 * Drukas audits. Avots: docs/audits/print.md
 * PRINT_KNOWN_DEBT_COUNT = atvērtie parādi (bez «lēmums Claude/Nils» drošajiem labojumiem).
 */
export type PrintAuditDebtStatus = "open" | "resolved";

export type PrintAuditDebt = {
  id: `PRINT-${string}`;
  file: string;
  line: string;
  scenario: string;
  risk: string;
  recommendation: string;
  status: PrintAuditDebtStatus;
  /** Vizualizācijas / produkta izvēle - nepieciešams Nila vai Claude lēmums pirms implementācijas. */
  decision?: "Claude/Nils";
  resolvedNote?: string;
};

/** Pilns saraksts PRINT-001..PRINT-020 (secība nemainās). */
export const PRINT_AUDIT_ALL: PrintAuditDebt[] = [
  {
    id: "PRINT-001",
    file: "app/globals.css",
    line: "3535+",
    scenario: "Ctrl/⌘+P jebkurā publiskajā lapā ar `app/[locale]/layout.tsx` (mājas, cenas, juridiskie).",
    risk: "`html`/`body` `overflow-x: hidden|clip` un daudzi bloki ar `overflow: hidden` drukā var nogriezt platus tabulu/rindu saturu, ja pārlūks neizlaiž automātiski platumu.",
    recommendation: "Pievienot globālu `@media print` bloku: `overflow: visible` dokumenta saknei un tipiskiem saturam; tabulām `break-inside: avoid` + `table-layout` pārbaudi.",
    status: "resolved",
    resolvedNote: "2. solis: `app/globals.css` @media print - overflow visible html/body/#main-content.",
  },
  {
    id: "PRINT-002",
    file: "app/globals.css",
    line: "29-61",
    scenario: "Ctrl+P publiskajā vietnē ārpus `data-site-theme=\"light\"` lapām.",
    risk: "Noklusējuma tumšā tēma (`--site-body-bg` #121418, balts teksts) drukā bieži paliek tumša (ja lietotājs neieslēdz «Drukāt fonus») vai teksts kļūst nelasāms.",
    recommendation: "`@media print` piespiedu gaišs fons un tumšs teksts `html, body`; `print-color-adjust: exact` tikai vietās, kur vajag zīmola krāsas.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-003",
    file: "app/admin/admin-print.css",
    line: "1-28",
    scenario: "Ctrl+P admin darba virsmā (pasūtījums, IRISS sadaļas bez īpaša drukas režīma).",
    risk: "Nav `@media print` admin čaulai: sānu izvēlne, `AdminBgJobsBanner`, mobilā apakšējā josla un fona `admin-ios-theme` drukā paliek redzami.",
    recommendation: "Kopējs admin `@media print`: slēpt navigāciju, fona darbus, peldošās joslas; atstāt tikai galveno saturu vai brīdināt, ka jālieto iebūvētās «Drukāt» pogas.",
    status: "resolved",
    resolvedNote: "2. solis: `admin-print.css` - sānjosla, tab bar, amx dock, overflow visible.",
  },
  {
    id: "PRINT-004",
    file: "app/admin/admin-print.css",
    line: "7",
    scenario: "Drukāšana, kamēr redzams fona darbu paziņojums apakšējā labajā stūrī.",
    risk: "`position: fixed` bloks pārklāj pasūtījuma saturu lapās 1..n.",
    recommendation: "`.admin-bg-jobs-banner { display: none !important; }` drukā vai pārvietot uz `@media screen` tikai.",
    status: "resolved",
    resolvedNote: "2. solis: `[data-admin-bg-jobs]` display none drukā.",
  },
  {
    id: "PRINT-005",
    file: "app/admin/admin-print.css",
    line: "12",
    scenario: "Ctrl+P PRO pasūtījuma skatā (dators, soli pa solim josla).",
    risk: "`sticky top-0` navigācija drukā atkārtojas katrā lapā un aizņem vertikālo vietu.",
    recommendation: "Drukā slēpt `nav[aria-label=\"Soli pa solim\"]` vai pāriet uz `@media screen` sticky.",
    status: "resolved",
    resolvedNote: "2. solis: slēpta + position static drukā.",
  },
  {
    id: "PRINT-006",
    file: "app/admin/admin-print.css",
    line: "13",
    scenario: "Ctrl+P pasūtījumā ar atvērtu PDF joslu (md+).",
    risk: "Fiksētā apakšējā PDF josla ar pogām drukā nogriež apakšējo saturu un drukā UI elementus.",
    recommendation: "`@media print` slēpt `[data-order-pdf-bar]`; atskaitēm lietot «Drukājamā versija» (atsevišķs HTML logs).",
    status: "resolved",
    resolvedNote: "2. solis: `[data-order-pdf-bar]` display none drukā.",
  },
  {
    id: "PRINT-007",
    file: "components/admin/OrderDetailWorkspace.tsx",
    line: "5843-5858",
    scenario: "Galvenais drukas ceļš: ģenerēts atskaites HTML + `window.print()` jaunā logā.",
    risk: "iOS Safari un daži Android pārlūki pievieno lapas URL un datumu galvenē/kājenē; atšķiras no servera PDF (komentārs pie telefona servera PDF ~5810).",
    recommendation: "Turpināt priorizēt servera PDF telefonā; drukas ceļam dokumentēt ierobežojumu un pārbaudīt «Drukājamā versija» (`printInk`) kontrastu.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-008",
    file: "components/admin/iriss-logistika/IrissLogistikaClient.tsx",
    line: "715-815",
    scenario: "Ctrl+P loģistikas kartē bez pogas «Drukāt karte».",
    risk: "Klase `html.iriss-log-printing`, `isolateElementForPrint` un baltais fons ieslēdzas tikai caur `setPrinting(true)`; parasts Ctrl+P drukā admin čaulu, kartes rīkjoslu un mobilās joslas.",
    recommendation: "`beforeprint`/`afterprint` notikumi, kas aktivizē to pašu ceļu kā poga, vai skaidrs brīdinājums UI.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-009",
    file: "components/admin/iriss-logistika/IrissLogistikaClient.tsx",
    line: "809-815",
    scenario: "«Drukāt karte» ar interneta savienojumu.",
    risk: "Pirms `window.print()` tiek veikts `POST /api/admin/iriss/logistika/print` (audita piezīme: nav reāls tīkls šajā solī); offline/VPN gadījumā statistika var neierakstīties, bet druka turpinās.",
    recommendation: "Novērtēt, vai POST jāatdal no drukas (fire-and-forget kļūdas nerādīt) vai jābrīdina operators.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-010",
    file: "components/iriss-piedavajumi/piedavajumi.css",
    line: "1169+",
    scenario: "Ctrl+P piedāvājuma priekšskatījumā `/admin/iriss/piedavajumi/[id]/skats`.",
    risk: "`.pd-preview-bar` (brīdinājums + «Atpakaļ») nav `pdc-noprint`; nonāk uz papīra.",
    recommendation: "Pievienot `pdc-noprint` klasei vai `@media print { .pd-preview-bar { display: none; } }`.",
    status: "resolved",
    resolvedNote: "2. solis: `.pdv .pd-preview-bar` display none @media print.",
  },
  {
    id: "PRINT-011",
    file: "components/iriss-piedavajumi/piedavajumi.css",
    line: "1169+",
    scenario: "Ctrl+P mobilajā piedāvājumu redaktorā (`PiedavajumsDetail`, `.pdv`).",
    risk: "`.pd-fab` un `.pd-bottom` ir `position: fixed` bez drukas slēpšanas (atšķirībā no `.pdc-print` PDF lapas).",
    recommendation: "`.pdv .pd-fab, .pdv .pd-bottom { display: none !important; }` zem `@media print` vai izmantot tikai `/pdf` ceļu drukai.",
    status: "resolved",
    resolvedNote: "2. solis: `.pdv .pd-fab` / `.pd-bottom` slēpti drukā.",
  },
  {
    id: "PRINT-012",
    file: "lib/generate-invoice-html.ts",
    line: "267+",
    scenario: "Admin `GET /api/admin/invoice/[sessionId]` → pārlūka druka (HTML priekšskatījums).",
    risk: "Tikai `body` padding mainīts; nav `print-color-adjust`, `@page` malu vai UI bez pogām (šeit UI nav, bet tabula var lūzt starp lapām).",
    recommendation: "Paplašināt `@media print`: `@page` malas, `thead { display: table-header-group }`, `break-inside: avoid` rindkopām.",
    status: "resolved",
    resolvedNote: "2. solis: thead + break-inside @media print (bez krāsām).",
  },
  {
    id: "PRINT-013",
    file: "lib/invoice-download-unauthorized.ts",
    line: "73-75",
    scenario: "Neautorizēts rēķina lejupielādes HTML (`Accept: text/html`).",
    risk: "Tumšs `#07080a` fons un gaišs teksts drukā patērē tinti un var būt nelasāms bez «Drukāt fonus».",
    recommendation: "`@media print { body { background:#fff; color:#1d1d1f; } }` šim minimālajam HTML.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-014",
    file: "components/client-report-link/ClientReportLinkView.tsx",
    line: "14-22",
    scenario: "Ctrl+P klienta saites ielādes lapā (`/lv/atskaite/...` → `klienta-atskaite`).",
    risk: "Nav `@media print`; pogas/saites drukā kā ekrānā; nav optimizācijas A4 (šeit paredzēta PDF lejupielāde, ne druka).",
    recommendation: "Vai nu dokumentēt «lietot Lejupielādēt PDF», vai pievienot vieglu print CSS (slēpt dekoratīvo ēnu, `break-inside` blokiem).",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-015",
    file: "lib/client-report-html.ts",
    line: "3551-3555",
    scenario: "«Drukājamā versija» / atskaite HTML bez `provin-report-print-ink` klases.",
    risk: "Drukā saglabāts pelēks `#64748b` mikroteksts (`pdf-life-card__body-text`); uz lāzera printera zaudē kontrastu (atsevišķs `clientReportPrintInkCss` jau pastāv).",
    recommendation: "Noklusēt `printInk` drukas ceļā vai automātiski pievienot `PROVIN_REPORT_PRINT_INK_CLASS` drukai.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-016",
    file: "app/globals.css",
    line: "3544+",
    scenario: "Ctrl+P publiskajā lapā pirms sīkdatņu izvēles vai ar redzamu paneli.",
    risk: "Fiksēts `cookie-consent-panel` (`z-[100]`) nonāk drukā; nav `@media print` (tikai `visibility:hidden` kad atvērta mobilā izvēlne).",
    recommendation: "`.cookie-consent-panel { display: none !important; }` zem `@media print` globals.css.",
    status: "resolved",
    resolvedNote: "2. solis: globals.css @media print.",
  },
  {
    id: "PRINT-017",
    file: "app/globals.css",
    line: "3544+",
    scenario: "Ctrl+P publiskajā lapā ar redzamu WhatsApp / pasūtīšanas joslu.",
    risk: "`.provin-order-bar` un `.provin-whatsapp-fab2` fiksēti apakšā; drukā aizsedz saturu.",
    recommendation: "Globāls `@media print` slēpj `.provin-order-bar`, `.provin-whatsapp-fab2`.",
    status: "resolved",
    resolvedNote: "2. solis: globals.css @media print.",
  },
  {
    id: "PRINT-018",
    file: "app/[locale]/partneriem/konts/layout.tsx",
    line: "29-34",
    scenario: "Ctrl+P B2B partnera kontā (arhīvs, maks, rēķinu saites).",
    risk: "Tumšs `demoRoot` / `text-zinc-100` bez drukas pārraksta; tabulas un `Footer` drukā ar tumšu fonu.",
    recommendation: "B2B konta `@media print`: gaišs fons, tumšs teksts, slēpt navigāciju/CTA; rēķini jau ved uz PDF API.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-019",
    file: "(projekts)",
    line: "-",
    scenario: "Drukā saites ar URL drukājumā (pārlūka noklusējums; nav mūsu CSS).",
    risk: "Repo nav neviena `a[href]::after { content: url(...) }` vai līdzīga drukas stila; garas `https://` rindas salauž izkārtojumu atskaitēs/piedāvājumos.",
    recommendation: "Definēt drukas politiku: slēpt dekoratīvās saites, atstāt tikai būtiskās ar saīsinātu URL vai bez paplašinājuma.",
    status: "open",
    decision: "Claude/Nils",
  },
  {
    id: "PRINT-020",
    file: "app/p/layout.tsx",
    line: "20-26",
    scenario: "Ctrl+P IRISS publiskajās `/p/...` un `/a/...` (piedāvājums, auto koplietošana).",
    risk: "Importē `globals.css`, bet nav `@media print`; galerijas/lightbox `fixed` stāvokļi teorētiski var nonākt drukā; peldošie CTA bez slēpšanas.",
    recommendation: "Atsevišķs `@media print` IRISS publiskajam apvalkam: slēpt modāļus, apakšējās joslas, atstāt tikko auto kartīti.",
    status: "open",
    decision: "Claude/Nils",
  },
];

export const PRINT_AUDIT_DEBTS = PRINT_AUDIT_ALL.filter((d) => d.status === "open");

export const PRINT_KNOWN_DEBT_COUNT = PRINT_AUDIT_DEBTS.length;

if (PRINT_AUDIT_ALL.length !== 20) {
  throw new Error(`PRINT_AUDIT_ALL.length (${PRINT_AUDIT_ALL.length}) !== 20`);
}
if (PRINT_AUDIT_DEBTS.length !== PRINT_KNOWN_DEBT_COUNT) {
  throw new Error(
    `PRINT_AUDIT_DEBTS.length (${PRINT_AUDIT_DEBTS.length}) !== PRINT_KNOWN_DEBT_COUNT (${PRINT_KNOWN_DEBT_COUNT})`,
  );
}