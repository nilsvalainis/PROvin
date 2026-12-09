# Apstiprinājuma dialogu audits (`window.confirm`, `window.prompt`, lietotnes modāļi)

Datums: 2026-12-04 (1. solis: žurnāls). **2. solis (2026-12-04):** drošie labojumi - `lib/operator-confirm-text.ts`, objektu nosaukumi CONF-005..007, busy aizsardzība tur, kur skarti faili.

Apjoms: admin PROVIN/IRISS, B2B admin, publiskās klientu plūsmas (piedāvājuma apstiprinājums, hero).

## Saistība (nedublē)

| Audits | PR / fails | Ko šis fails **neskata** |
|--------|------------|---------------------------|
| Modāļi un tastatūra | [#1735](https://github.com/nilsvalainis/PROvin/pull/1735) `docs/audits/modals-shortcuts.md` | Send/atmaksas **logu** Esc, Tab slazds, portāli, backdrop |
| Lietotāja atgriezeniskā saite | [#1730](https://github.com/nilsvalainis/PROvin/pull/1730) `docs/audits/action-feedback.md` | `window.alert`, inline `role="alert"` pēc kļūdām |

Šeit: **vai un kā** operators/klients apstiprina bīstamu darbību pirms tās izpildes.

## Inventarizācija (2026-12-04)

| Mehānisms | Aptuveni | Valoda / konteksts |
|-----------|----------|-------------------|
| `window.confirm` | ~70 izsaukumi, ~50 TS/TSX faili | Galvenokārt admin LV |
| `window.prompt` | 3 | Admin LV |
| `confirm()` bez `window.` | 2 | `AdminBlogPostEditor.tsx` (blogs admin LV) |
| Lietotnes apstiprinājums (nav native) | 15+ komponenti / plūsmas | Skat. CONF-002 |

**Labi paraugi (atsauce 2. solim):** `IrissWaybillStopConfirm`, `WaybillCancelDialog`, `WaybillDeleteDialog`, `IrissPasutijumiListClient` miskastes dialogs, `PdClientActions` (publiska saite), `VinScanV4Paid`, `Tp5MiniConfirmModal`, dīlera/audita/atmaksas sūtīšanas **modāļi** (galvenā aizsardzība pogā modālī, ne `window.confirm` pirms atvēršanas).

## Metodika

- `rg 'window\.confirm|window\.prompt'` un `confirm(` admin/B2B/iriss komponentēs.
- Bīstamās klases: dzēst, atmaksa, sūtīt klientam, maksas avota ielāde, pavadzīmes pārtraukšana, partnera dzēšana, darba zonas atjaunošana.
- Pārbaudīta: objekta nosaukšana tekstā, konsekventums (confirm vs bez), Vitest mock atkarības, `type="button"` uz bīstamajām pogām custom logos.
- **Nav** pārbaudīts reālā iOS Safari / PWA standalone (tikai koda komentāri un zināma platformas uzvedība).

## Atradumu kopsavilkums

| ID | Smagums | Statuss 2. solī | Fails:rinda (orientieris) |
|----|---------|-----------------|---------------------------|
| CONF-001 | A | atvērts | vairāki (~50 faili) |
| CONF-002 | A | atvērts | `components/admin/IrissWaybillMobileForm.tsx:564-567` vs ~70 native |
| CONF-003 | A | atvērts | `window.confirm` visur (platforma) |
| CONF-004 | V | daļēji | skarti faili (busy); pārējais admin |
| CONF-005 | V | **labots** | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx` |
| CONF-006 | V | **labots** | `components/admin/IrissPasutijumiListClient.tsx` |
| CONF-007 | V | **labots** | `components/admin/AdminOrdersTable.tsx` |
| CONF-008 | A | lēmums | `components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx:60-71` |
| CONF-009 | V | lēmums | `components/admin/iriss-logistika/IrissLogistikaAuctionSourcesPanel.tsx:73-85` |
| CONF-010 | V | lēmums | `components/admin/AdminListingCoverPhoto.tsx:76-87` |
| CONF-011 | V | atvērts | 6+ send/refund faili + `lib/admin-bg-jobs-client.ts` |
| CONF-012 | Z | atvērts | `components/admin/AdminBlogPostEditor.tsx:103,124` |
| CONF-013 | A | atvērts | 3 `prompt` vietas |
| CONF-014 | Z | lēmums | `lib/b2b-report-lang-lock.ts:15-19` |
| CONF-015 | Z | atvērts | maksas avoti (CarVertical / AutoDNA / ingest) |
| CONF-016 | Z | atvērts | `lib/vin-scan/userscript-checkcar-full.test.ts`, `lib/carvertical-purchase.test.ts` |
| CONF-017 | V | atvērts | `components/admin/iriss-piedavajumi/PdClientMessages.tsx:183` |
| CONF-018 | Z | lēmums | sūtīšana / atmaksa (MOD saistība) |
| CONF-019 | V | lēmums | `components/admin/AdminListingAnalysisPhotos.tsx` u.c. vs cover |
| CONF-020 | Z | atvērts | `public/userscripts/provin-vin-autofill.user.js:334` |

---

### CONF-001 - Gandrīz visa admina aizsardzība ir `window.confirm`

- **Scenārijs:** Operators dzēš avotu laukus, ielādē maksas datus, sūta uz citu e-pastu u.c.
- **Risks:** Vienots UX ar pārlūka native dialogu; grūti pielāgot mobiliem, vājāka pieejamība; testi mocko globāli.
- **Ieteikums:** 2. solī kopīgs `confirmOperatorAction()` (vai `AdminConfirmDialog`) ar LV tekstu, `role="alertdialog"`, skaidru primāro/sekundāro pogu; pakāpeniska migrācija no visbīstamākajām (maksas, dzēst, sūtīt).
- **Pierādījums:** ~70 `window.confirm` repozitorijā; custom tikai atsevišķās plūsmās (sk. CONF-002).

### CONF-002 - Zināma problēma iOS / PWA: daļa jau izākta, pārējais nē

- **Scenārijs:** IRISS pavadzīme telefonā (standalone) vai operators PWA režīmā.
- **Risks:** `window.confirm` / `prompt` standalone Safari var būt aizkavēts, neparādīties vai uzvesties kā bloķējošs系统 dialogs ārpus lapas; iframe kontekstos (reti adminā) var tikt ignorēts.
- **Ieteikums:** Bīstamajām mobilajām plūsmām tikai lietotnes modāļi (kā `WaybillCancelDialog`, komentārs 07.11). Pārējiem admin ekrāniem - prioritāte pēc lietojuma mobilajā.
- **Pierādījums:** `IrissWaybillMobileForm.tsx:564-567`; `PdClientActions.tsx:9`; `IrissKomandaAivaramChat.tsx:210`.

### CONF-003 - Native `confirm`: Enter parasti apstiprina (OK / Jā)

- **Scenārijs:** Operators apstiprina dzēšanu vai maksas ielādi un reflex spiež Enter.
- **Risks:** Pārlūka `window.confirm` noklusējums parasti ir **apstiprināt**; nejauša naudas izsaukuma vai dzēšanas risks.
- **Ieteikums:** Custom dialogos bīstamā poga **ne** būtu noklusējuma submit; primārā = «Atcelt» vai abām pogām `type="button"` + eksplicīts Enter handler (tikai Atcelt). Native migrācijā - apzināties, ka labojums ir tikai ar custom UI.
- **Pierādījums:** `IrissWaybillStopConfirm.test.tsx` pārbauda `type="button"`; native confirm šo nekontrolē.

### CONF-004 - Dubultklikšķis pēc apstiprinājuma

- **Scenārijs:** Operators divreiz ātri klikšķina «Dzēst» vai «Ielādēt».
- **Risks:** `window.confirm` bloķē UI līdz atbildei - dubultklikšķis **pirms** confirm parasti nesauc darbību divreiz. Pēc `true` atgriešanās pogai vairs nav confirm, un ja nav tūlītējs `disabled`, iespējams dubultts API izsaukums.
- **Ieteikums:** Tūlīt pēc `confirm === true` uzlikt `busy` / `disabled` (daļa jau darīta); custom dialogos obligāti `disabled={busy}` uz «Jā» (sk. `IrissWaybillStopConfirm`).
- **Pierādījums:** `AdminB2bPartnerEditForm.tsx` ieliek `setDeleting(true)` pēc confirm; ne visās vietās pārbaudīts vienādi.

### CONF-005 - Piedāvājuma statusa maiņa bez konkrētā PD numura

- **Scenārijs:** Admin atzīmē «apstiprināts» / «noraidīts» / «atjaunot».
- **Risks:** Visi trešie operatori redz vienādu generic tekstu; grūtāk pārbaudīt pareizo ierakstu.
- **Ieteikums:** Tekstā iekļaut `irissPdNumberLabel(rec.number)` (dzēšanai jau lieto `irissPdDeleteConfirm`).
- **Fails:** `PiedavajumsDetail.tsx:490-492`.

### CONF-006 - IRISS pasūtījuma miskaste: dialogs bez identifikatora

- **Scenārijs:** Swipe / dzēšana pasūtījumu sarakstā.
- **Risks:** Operators neapstiprina konkrētu pasūtījumu, VIN vai numuru - tikai generic «Pārvietot uz Miskasti?».
- **Ieteikums:** Virsrakstā rādīt pasūtījuma atslēgu (numurs, auto, VIN) no `deleteTargetId` rindas.
- **Fails:** `IrissPasutijumiListClient.tsx:888-889`.

### CONF-007 - Manuālā PRO pasūtījuma dzēšana bez VIN / ID

- **Scenārijs:** `AdminOrdersTable` manuālā pasūtījuma dzēšana.
- **Risks:** «Dzēst šo manuālo pasūtījumu?» - nenosauc VIN vai session.
- **Ieteikums:** Īss identifikators tabulas rindā (VIN vai pasūtījuma etiķete).
- **Fails:** `AdminOrdersTable.tsx:485`.

### CONF-008 - Maršruta šablona dzēšana bez apstiprinājuma

- **Scenārijs:** Loģistikā «Dzēst» blakus šablonam.
- **Risks:** Neatgriezeniska dzēšana ar vienu klikšķi; atšķirībā no `IrissLogistikaCargoPlan.tsx:1296`, kur ir `window.confirm`.
- **Ieteikums:** Vienots `cargoExitConfirmText` / `window.confirm` ar šablona `name` vai kopīgs custom dialogs.
- **Fails:** `IrissLogistikaRouteTemplatesPanel.tsx:60-71`.

### CONF-009 - Izsoļu avota dzēšana bez apstiprinājuma

- **Scenārijs:** «Dzēst» pielāgotajam avotam loģistikā.
- **Risks:** Viena klikšķa DELETE; iebūvētie avoti atgriež kļūdu, pielāgotie - pazūd.
- **Ieteikums:** Apstiprinājums ar avota nosaukumu/URL.
- **Fails:** `IrissLogistikaAuctionSourcesPanel.tsx:73-85`.

### CONF-010 - Vāka foto noņemšana bez confirm

- **Scenārijs:** Sludinājuma vāka bildes noņemšana pasūtījumā.
- **Risks:** Atšķirībā no `AdminListingAnalysisPhotos.tsx:576` (dzēš visas - ar confirm), viena vāka bilde noņemas bez soli.
- **Ieteikums:** Vienota politika: vai vāks ir «nekaitīgs» (bez confirm), vai jāvienādzina ar galerijas dzēšanu.
- **Fails:** `AdminListingCoverPhoto.tsx:76-87`.

### CONF-011 - Saņēmēja mismatch: atkārtots `window.confirm` teksts

- **Scenārijs:** E-pasta saņēmējs atšķiras no pasūtījumā saglabātā.
- **Risks:** Tas pats triju rindu patterns 6+ failos; dažviet `runBgSendWithConfirms` ar injicējamu `confirm`, dažviet lokāls `window.confirm` (grūtāk testēt un tulkot).
- **Ieteikums:** Visiem send ceļiem izmantot `runBgSendWithConfirms` vai kopīgu `confirmRecipientOverride()` ar VIN/session kontekstu tekstā.
- **Faili:** `AdminDealerSendDialog.tsx`, `AdminAuditSendDialog.tsx`, `AdminDealerRefundDialog.tsx`, `AdminAuctionArchiveReport.tsx`, `OrderDetailWorkspace.tsx:7096`, `lib/admin-bg-jobs-client.ts:181`.

### CONF-012 - `confirm()` bez `window.` prefiksa

- **Scenārijs:** Bloga ieraksta / komentāra dzēšana SSR/CSR vidē.
- **Risks:** Tehniski `confirm` = `window.confirm`, bet sliktāka meklējamība un ESLint noteikumi; ja kādreiz izolēts konteksts - atšķirīga uzvedība.
- **Ieteikums:** Explicit `window.confirm` vai migrācija uz custom dialogu.
- **Fails:** `AdminBlogPostEditor.tsx:103,124`.

### CONF-013 - `window.prompt` (3 vietas)

- **Scenārijs:** PD atcelšanas iemesls, Tiptap saite, Dropbox foto avota nosaukums.
- **Risks:** Tādas pašas iOS/PWA problēmas kā CONF-002; slikta pieejamība; nevar stilizēt.
- **Ieteikums:** Admin ievades mini-modālis ar lauku (kā atmaksas logs).
- **Faili:** `PiedavajumsDetail.tsx:486`, `AdminProvinTiptapEditor.tsx:126`, `AdminOrderDropboxSync.tsx:31`.

### CONF-014 - B2B PDF valodas atbloķēšana (admin)

- **Scenārijs:** Operators maina partnera izvēlēto atskaites valodu ģenerējumā.
- **Risks:** Teksts LV ar `preferredLang.toUpperCase()` - pareizi adminam; nav RU/EN operatora UI (OK).
- **Ieteikums:** **lēmums Claude/Nils:** atstāt `window.confirm` vai iekļaut tajā pašā PDF modālī kā MOD sērijā.
- **Fails:** `lib/b2b-report-lang-lock.ts:15-19`.

### CONF-015 - Maksas avoti: confirm ir, bet UX šķēršļi atšķiras

- **Scenārijs:** CarVertical, AutoDNA, JoJ, ASV, Speckr, TheCarApi atkārtota ielāde.
- **Risks:** Daži izmanto centrālas konstantes (`CARVERTICAL_PURCHASE_CONFIRM_LV`), citi lokālus teikumus; VIN SCAN v4 ir **in-app** divsoļu UX (`VinScanV4Paid`) - labāk par `window.confirm`.
- **Ieteikums:** Vienot maksas avotu apstiprinājumu uz VIN SCAN v4 parauga; servera `confirm:true` paliek (API jau testēts).
- **Pierādījums:** `lib/carvertical-purchase.test.ts`, `lib/autodna-auto.test.ts`.

### CONF-016 - Testu atkarība no `window.confirm`

- **Scenārijs:** CI/Vitest; userscript E2E simulācija.
- **Risks:** Ja confirm pāriet uz custom komponenti, testi jāpārraksta uz uzvedību (ne tikai mock).
- **Ieteikums:** Jaunam kodam injicējams `confirm` kā `runBgSendWithConfirms`; komponentu testi ar `renderHtml`, ne globālu mock.
- **Faili:** `userscript-checkcar-full.test.ts:228`, `carvertical-purchase.test.ts:644`.

### CONF-017 - Atbildes publicēšana piedāvājumā: īss native confirm

- **Scenārijs:** Operators padara privātu atbildi redzamu klienta saitē.
- **Risks:** Teksts neiekļauj atbildes satura fragmentu vai PD numuru.
- **Ieteikums:** Custom solis ar kopsavilkumu vai papildināt tekstu ar piedāvājuma etiķeti.
- **Fails:** `PdClientMessages.tsx:183`.

### CONF-018 - Sūtīšana un atmaksa: apstiprinājums modālī, ne `confirm` pirms atvēršanas

- **Scenārijs:** «Sūtīt klientam», «Atgriezt maksājumu».
- **Risks:** Zems, ja operators apzinās, ka pats modālis ir «dry-run»; augsts, ja sagaida papildu confirm pirms modāļa.
- **Ieteikums:** **lēmums Claude/Nils:** vai atvērt send/refund bez iepriekšēja confirm (šodienas UX) ir OK. MOD audits skata modāļa aizvēršanu, ne šo.
- **Saistība:** [#1735](https://github.com/nilsvalainis/PROvin/pull/1735) MOD-004..008.

### CONF-019 - Nekaitīgām darbībām konsekventums

- **Scenārijs:** Stāvokļa maiņa «Auto atvests?» loģistikā / autoparkā.
- **Risks:** Ir confirm, lai gan darbība nav dzēšana - tas ir OK (pārāk daudz confirm), bet dažas līdzīgas (foto vāks CONF-010) confirm nav.
- **Ieteikums:** Politika: dzēšana / nauda / sūtīšana klientam = obligāts confirm; kosmētika = bez confirm. Dokumentēt `docs/audits/confirm-dialogs-policy.md` (2. solis).

### CONF-020 - Userscript CheckCar importa confirm

- **Scenārijs:** Operators ieliek atskaiti «nepareizajā» VIN lapā.
- **Risks:** Native confirm ar VIN tekstu - labs saturs, bet atkarīgs no PWA.
- **Ieteikums:** Atstāt līdz brīdim, kamēr userscript paliek ārpus React; pēc migrācijas - tas pats `confirmOperatorAction`.
- **Fails:** `public/userscripts/provin-vin-autofill.user.js:334-338`.

## Garās svītras (— / –)

Apstiprinājumu konstantēs un help tekstos pārbaudītas ar esošajiem testiem (`DEALER_DATA_RETRY_NO_RECHARGE_HINT`, `OFFER_UNSAVED_CLOSE_CONFIRM`, `irissPdDeleteConfirm` u.c.) - **aizliegtās svītras nav**. Dinamiskos template tekstos (`confirmMessage` no servera) automātiska pārbaude nav.

## Kopsavilkums

- Kopā **20** CONF ieraksti; pēc 2. solī **17** atvērti (`CONFIRM_DIALOGS_KNOWN_DEBT_COUNT`).
- 2. solī: `lib/operator-confirm-text.ts` + wired CONF-005..007; **nav** jaunu confirm uz CONF-008..010; **nav** custom modāļu vietā `window.confirm` (#1735).
- Nākamais: kopīgs UI komponents (CONF-001), iOS migrācija (CONF-002), lēmumi CONF-008..010 / CONF-014 / CONF-018 / CONF-019.
- **Nav merge/deploy** šajā solī.

## Testu saite

- `lib/confirm-dialogs-audit.test.ts` - `it.todo` katram atvērtajam CONF, reģistrācijas testi labajiem paraugiem.