# Nesaglabātu izmaiņu un formu iesniegšanas audits (admin PROVIN + IRISS)

**Datums:** 2025-12-04  
**Apjoms:** 1. solis - tikai audits, bez produkta koda labojumiem (izņemot šo dokumentu un `lib/unsaved-changes-audit.test.ts`).  
**Metode:** koda pārbaude (beforeunload, navigācija, saglabāšanas pogas, autosave, modāļi). Nav veikti reāli tīkla izsaukumi, e-pasti vai pārlūka manuālie testi šajā solī.

## Īss secinājums

- **IRISS** galvenajiem lielajiem redaktoriem (Pasūtījums, Radars/Scan, Piedāvājums, Iestatījumu komisija) ir `IrissUnsavedChangesGuard` + bieži autosave/rezerves kopija.
- **PRO** pasūtījuma darba zonai ir **agresīvs fona saglabāšanas** modelis (localStorage + servera PATCH uz navigāciju/tab aizvēršanu), bet **nav lietotāja apstiprinājuma dialoga** pirms iziešanas.
- **Autoparks v2** saglabā **uzreiz pa laukam** (blur/Enter); globāla „dirty” navigācijai nav.
- Vairākām **PRO** formām (blogi, tekstu šabloni, B2B partneris, komisijas rēķins, konsultācijas) **nav** vienota nesaglabātu izmaiņu aizsardzības slāņa.
- **Programmatiska** `router.push` / `router.replace` **apiet** `IrissUnsavedChangesGuard` (tas ķer tikai `<a>` klikšķus un `popstate`).

## Redaktori un formas (inventārs)

| Apgabals | Komponents / vieta | Saglabāšana | Navigācijas aizsardzība |
| --- | --- | --- | --- |
| PRO pasūtījums | `OrderDetailWorkspace.tsx` + `AdminOrderDetailView.tsx` | Autosave + manuāla poga; orderEdits atsevišķi | Flush (keepalive), bez confirm |
| PRO konsultācija | `ConsultationDetailWorkspace.tsx` | Workspace persist | localStorage `beforeunload` |
| PRO blogi | `AdminBlogPostEditor.tsx` | Manuāla PUT | Nav |
| PRO teksti/šabloni | `AdminMessageTemplatesPage.tsx` | Manuāla PUT | Nav |
| PRO B2B partneris | `AdminB2bPartnerEditForm.tsx`, `AdminB2bPartnerCreateForm.tsx` | Manuāla PATCH/POST | Nav |
| PRO izmaksas | `AdminCostsView.tsx` (`CostEditForm`) | PATCH uz submit | Nav (mēneša tabs = `<Link>`) |
| PRO komisijas rēķins | `PkdCommissionInvoiceTool.tsx` | Saglabāt melnrakstu / PDF | Nav |
| PRO avota lauki | `AdminSavableTextField.tsx` | Lokāls „Labot/Saglabāt” + `onChange` uz vecāku | Atkarīgs no vecāka |
| IRISS pasūtījums | `IrissPasutijumsEditor.tsx` | Autosave + manuāli | `IrissUnsavedChangesGuard` |
| IRISS radars | `IrissScanEditor.tsx` | Autosave | `IrissUnsavedChangesGuard` |
| IRISS piedāvājums | `PiedavajumsDetail.tsx` | Autosave 1,2 s + poga | `IrissUnsavedChangesGuard` |
| IRISS piedāv. jauns | `PiedavajumsNew.tsx` | Tūlītēja POST navigācija | Nav (īslaicīga plūsma) |
| IRISS iestatījumi | `IrissTameCommissionSettingsForm.tsx` | Manuāli + dok | `IrissUnsavedChangesGuard` |
| IRISS lietotāji | `IrissStaffUsersClient.tsx` | PATCH uz „Saglabāt” | Nav |
| IRISS Autoparks v2 | `AutoparksV2Pamatdati.tsx` u.c. | `ap2PatchJson` uz blur | `beforeunload` tikai PATCH laikā |
| IRISS loģistika | `IrissLogistika*.tsx` | Dažādi POST/PATCH | Daļēji `confirm` destructīvām |
| IRISS pavadzīmes | `IrissWaybillMobileForm.tsx` | API | Atcelšanas dialogs (ne `confirm`) |

## Esošie mehānismi (at_Reference)

- `IrissUnsavedChangesGuard.tsx` - `beforeunload`, capture fāzē `<a>` klikšķi, `popstate` ar modālu.
- `ap2-save.ts` - `beforeunload`, kamēr `ap2PatchJson` ir in-flight.
- `OrderDetailWorkspace.tsx` - `forceNavigationFlush`, `pointerdown` uz saitēm, `pathname` maiņa, `pagehide`.
- `lib/iriss-order-save-status.ts` - patiesā statusa teksta loģika IRISS pasūtījumam/piedāvājumam.

---

## Atradumi

| ID | Smagums | Fails:rinda (orient.) | Scenārijs | Risks | Ieteikums |
| --- | --- | --- | --- | --- | --- |
| UC-001 | A | `OrderDetailWorkspace.tsx:4416-4450` | Operatora aizver tabu vai pāriet prom no PRO pasūtījuma | Notiek flush ar `keepalive`, bet **nav** pārlūka „nesaglabātas izmaiņas” dialoga; PATCH var neizdoties (tīkls, 409) | **lēmums Claude/Nils:** vai PRO paliek tikai flush, vai papildus brīdinājums, ja `workspaceAutosaveStatus === "error"` vai serveris neatbild |
| UC-002 | V | `OrderDetailWorkspace.tsx:7772-7790` | Desktop „Saglabāt” pogā nav `dirty` prop | Poga vizuāli neparāda nesaglabātu stāvokli (tikai saved/saving/error) | Pievienot `dirty` no `workspaceDirtyRef` / salīdzinājuma ar hydration snapshot |
| UC-003 | V | `OrderDetailWorkspace.tsx:7700-7708` | Mobilā „Saglabāts” ikona | `saved` ieslēdzas arī uz `workspaceSaveFlash` / `idle`, pat ja fona autosave vēl kļūdījies | Saistīt „zaļo” ar pēdējo veiksmīgo servera PATCH (kā IRISS `saveStatus`) |
| UC-004 | A | `AdminMessageTemplatesPage.tsx:352-357` | `AdminSaveButton` vienmēr ar `dirty` | Operators nepazīst, vai šablonā ir nesaglabātas izmaiņas | Aprēķināt `dirty` no `subject`/`body` pret `selected.override` vai noklusējumu |
| UC-005 | A | `AdminMessageTemplatesPage.tsx:99-108,259-261,288` | Pārslēdz kanālu vai šablonu sarakstā | Vietējā redakcija **pazūd bez jautājuma** | Pirms `setSelectedId` / `setChannel` - confirm vai auto-save melnraksts |
| UC-006 | A | `AdminBlogPostEditor.tsx:73-100,146-148` | Atgriežas uz „Visi ieraksti” ar nesaglabātām izmaiņām | Zaudēts saturs (tikai `confirm` dzēšanai) | `IrissUnsavedChangesGuard` ekvivalents vai salīdzinājums ar `initialPost` |
| UC-007 | A | `AdminB2bPartnerEditForm.tsx:244-249` | Aiziet no partnera kartes ar nesaglabātiem laukiem | Zaudēti rekvizīti/cenas | `dirty` + guard vai `beforeunload` |
| UC-008 | V | `AdminB2bPartnerCreateForm.tsx:79-85` | „Aizvērt” jauno partneri ar aizpildītu formu | Datu zudums bez trace | Confirm, ja kāds lauks nav tukšs |
| UC-009 | K | `IrissUnsavedChangesGuard.tsx:36-49,70-89` | Pogas izsauc `router.push` (ne `<a>`) | Guard **neaktivizējas** - zināms arhitektūras trūkums | Kopīgs `useIrissNavigate()` ar dirty check vai Next.js navigation blocker |
| UC-010 | A | `IrissPasutijumsEditor.tsx:1103-1105` | „Jauns PD” ar nesaglabātu pasūtījumu | Prom navigācija, pasūtījuma izmaiņas var palikt tikai autosave/rezervē | Pirms `router.push` - `saveCurrentPage()` vai guard dialogu |
| UC-011 | A | `IrissPasutijumsEditor.tsx:1124,1147,1151` | Piedāvājums no sludinājuma / legacy PD | `router.push` uz PD bez saglabāšanas | Tāpat kā UC-010 |
| UC-012 | V | `IrissScanEditor.tsx:138-141,619-627` | Esc atceļ inline laukumu / dzēš un iet uz sarakstu | Esc **bez** saglabāšanas inline redaktorā; dzēšana navigē apiet guard ar `bypass` | Dokumentēt Esc; pēc dzēšanas OK |
| UC-013 | A | `IrissStaffUsersClient.tsx:294-297,404-417` | Maina lietotāju sarakstā vai aizver modāli ar nesaglabātām sadaļām | Tiesību izmaiņas pazūd | Confirm vai disable list click, kamēr `dirty` |
| UC-014 | V | `AutoparksV2Pamatdati.tsx:138-141` | Esc inline laukā | Ievade **netiek saglabāta**, bez brīdinājuma | **lēmums Claude/Nils:** atstāt kā ātru atcelšanu vai rādīt mazu hint |
| UC-015 | A | `AutoparksV2Pamatdati.tsx:137-137` | Aizver tabu, kamēr fokuss inline laukā (pirms `onBlur`) | Pēdējā vērtība **var nebūt nosūtīta** | `flush` uz `visibilitychange` / blur piespiedu |
| UC-016 | V | `AutoparksV2Cabinet.tsx:79` | Pārslēdz cab tab (`?t=`) | `router.replace` nesagaida pending `ap2PatchJson` | Disable tabs vai gaidīt `ap2-save` pending skaitītāju |
| UC-017 | V | `ConsultationDetailWorkspace.tsx:302-306` | Konsultācijas workspace | Tikai localStorage, bez lietotāja dialoga | Salīdzināt ar PRO pasūtījumu flush modeli |
| UC-018 | V | `AdminOrderDetailView.tsx:444-467` | Pasūtījuma lauki (kopsavilkums u.c.) ārpus workspace | `beforeunload` -> localStorage + keepalive PATCH | Dokumentēt kā apzinātu; pārklājums ar workspace |
| UC-019 | V | `PiedavajumsDetail.tsx:322-332,493` | Manuāla darbība, kamēr klusā saglabāšana notiek | Rinda un `await save()` mitigē; tomēr race, ja silent save fail bez `dirty` atjaunināšanas | Uzraudzīt `inFlight` + lietotāja kļūdas `autoErr` |
| UC-020 | V | `PiedavajumsDetail.tsx:477,690-697` | Statuss „Saglabāts HH:MM” | Laiks no `rec.updatedAt` - pēc veiksmīga saglabāšanas OK, bet mulsina pirms pirmās sesijas izmaiņas | Pēc lokāla save atjaunināt „tagad” vai rādīt „Saglabāts tikko” |
| UC-021 | V | `AdminCostsView.tsx:134-158` | Ātra dubulta submit (Enter + dubultklikšķis) | `onSubmit` neņem `if (busy) return` | Early return + disabled inputs, kamēr `busy` |
| UC-022 | V | `PkdCommissionInvoiceTool.tsx:347-365` | Aiziet no rēķina rīka | Nav guard; melnraksts tikai pēc „Saglabāt izmaiņas” | Dirty tracking vai periodic localStorage |
| UC-023 | V | `AdminSavableTextField.tsx:75-83` | Operators domā, ka poga saglabā uz serveri | Poga fiksē tikai **skata režīmu**; serveris caur vecāku `onChange`/workspace | UI teksts „Apstiprināt” / kliedēt workspace kontekstā |
| UC-024 | A | `AdminGlobalSearch.tsx:100-110` + IRISS redaktori | ⌘K meklēšana -> `router.push` | PRO: mitigē ar pathname flush; **IRISS: nav flush** | IRISS meklēšanai tāds pats guard kā UC-009 |
| UC-025 | A | `OrderDetailWorkspace.tsx:7751-7759` (UI) | Divas cilnes, tas pats pasūtījums | Ir konflikta baneris (servera revīzija); operators var pārrakstīt otras cilnes datus | Uzlabot presence/lock brīdinājumu (tik UI, CAS serverī) |
| UC-026 | V | `IrissStaffUsersClient.tsx` (invite modālis) | Jauns lietotājs - aizver modāli | Nav atsevišķa `dirty` invite formai | Confirm, ja email/sections ievadīti |
| UC-027 | V | `AdminB2bPartnerEditForm.tsx:67-78` | Validācijas kļūda cenu formātā | `setBusy(true)` pirms validācijas; `finally` atbrīvo - OK, bet **ievads paliek** | Jau OK; pārbaudīt, ka kļūdas teksts redzams |
| UC-028 | Z | `PiedavajumsNew.tsx` | Jauna piedāvājuma plūsma | Nav guard (nav ilgstoša redakcijas stāvokļa) | Pieņemams 1. solī; dokumentēt |

### Pozitīvi (ne parāda kā parādu)

- `PiedavajumsDetail.tsx` darbības `act()` saglabā pirms POST (`493`).
- `IrissPasutijumsEditor.tsx` piedāvājuma modālis: `OFFER_UNSAVED_CLOSE_CONFIRM` (`2365`).
- `ap2-save.ts` brīdina tab aizvēršanu PATCH laikā.
- PRO pasūtījums: vairāki navigācijas flush slāņi (`pointerdown`, `pathname`, unmount).

---

## UX / produkta lēmumi (gaida apstiprinājumu)

| Temats | Varianti | Statuss |
| --- | --- | --- |
| PRO pasūtījums - iziešana bez dialoga | A) tikai flush (tagad) B) dialogs, ja nesūtīts uz serveri C) dialogs vienmēr, ja dirty | **lēmums Claude/Nils** |
| Autoparks Esc | A) atcelt bez jautājuma B) confirm | **lēmums Claude/Nils** |
| Globāls IRISS navigācijas API | Viena `navigateWithUnsavedCheck` vs Next `useBlocker` | **lēmums Claude/Nils** |

---

## 2. solis (drošie labojumi, bez jauna UI)

**Datums:** 2025-12-04. Implementēti tikai mehānismi, kas novērš datu zudumu vai nepatiesu „Saglabāts”, bez jauniem apstiprinājuma dialogiem vai izskata maiņas.

| UC | Statuss | Kas izdarīts |
| --- | --- | --- |
| UC-003 | Labots | `lib/admin-workspace-save-indicator.ts` + PRO darba zona: „saglabāts” tikai pie `autosaveStatus === "saved"` un `saveServerOk` |
| UC-004 | Labots | `lib/message-template-editor-dirty.ts` + īsts `dirty` šablonu pogā |
| UC-005 | Labots | Pirms kanāla/šablona pārslēgšanas - `save()` ja dirty un validācija OK; `beforeunload` ja dirty |
| UC-006 | Labots | Blogam `beforeunload`, kad JSON atšķiras no pēdējā saglabātā |
| UC-007 | Daļēji | B2B partnera rediģēšanai `beforeunload`, kad forma dirty; bez modāļa |
| UC-009 | Labots | `lib/iriss-unsaved-nav-bridge.ts` + guard reģistrācija + globālā meklēšana |
| UC-010, UC-011 | Labots | `irissSaveBeforeNavigate` pirms `router.push` pasūtījuma PD plūsmās |
| UC-013 | Daļēji | `beforeunload`, kad dirty sadaļās; saraksta/modāļa pārslēgšana - parāds |
| UC-015 | Labots | Autoparks inline: `pagehide` / `visibilitychange` -> `blur` uz aktīvo lauku |
| UC-016 | Labots | `ap2WaitPendingPatches()` pirms kabineta `?t=` maiņas |
| UC-021 | Labots | Izmaksu forma: `if (busy) return`, disabled lauki/poga |
| UC-024 | Labots | Kā UC-009 (meklētājs izmanto bridge) |
| UC-027 | Labots | B2B partneris: dubultsubmit `if (busy) return` |

**Atlikušais parāds:** `UNSAVED_CHANGES_KNOWN_DEBT_COUNT = 15` (`lib/unsaved-changes-audit.test.ts`). UC-001, UC-002, UC-008, UC-012, UC-014 u.c. paliek `it.todo` ar *lēmums Claude/Nils*, kur vajag produkta lēmumu vai jaunu UI.

## Nākamais solis (turpinājums)

1. UC-001, UC-002, UC-008, UC-014 - produkta lēmumi.  
2. UC-013 (saraksts/modālis), UC-022, UC-025 - lielāki UX/CAS uzlabojumi.  
3. Katram UC - noņemt `it.todo` un samazināt `UNSAVED_CHANGES_KNOWN_DEBT_COUNT`.