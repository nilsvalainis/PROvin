# Lietotāja atgriezeniskās saites audits (admin PROVIN / IRISS un klientu plūsmas)

**Datums:** 2025-12-04. **1. solis:** audits. **2. solis (PR #1730):** droši labojumi esošajos paziņojumu mehānismos.

## Mērķis

Pārbaudīt, vai pēc darbībām (saglabāt, sūtīt, ģenerēt, augšupielādēt, dzēst, statusa maiņa, ielāde), ko izsauc pogas vai automātiskā saglabāšana, operators un klients redz saprotamu panākumu vai kļūdu, ielādes stāvokli ilgām darbībām, un vai mehānismi ir konsekventi.

## Metode

- Statiska koda pārbaude: `components/admin/**`, `components/b2b/**`, `components/client-link/**`, `components/pricing/**`, `components/iriss-*`, atbilstošie `lib/*-client*`.
- Netika veikti reāli API izsaukumi, e-pasti, maksājumi vai ārējie servisi.
- Labas prakses piemērs (ne parāds): `components/client-link/ClientLinkForm.tsx`, `components/admin/LoginForm.tsx` (inline `role="alert"`, ielāde pogā), `components/admin/iriss-logistika/IrissLogistikaClient.tsx` kravu plāna saglabāšana (rollback + `role="status"`).

## Kopsavilkums

| Kategorija | Skaits |
| --- | ---: |
| Klusi norīta kļūda (nav UI) | 10 |
| Servera/tehnisks teksts lietotājam | 9 |
| Konsekvence (`window.alert` vs inline) | 4 |
| Pieejamība (`role` / `aria-live`) | 4 |
| Panākums / stāvoklis bez apstiprinājuma vai bez paziņojuma | 3 |
| **Kopā (FB-001 … FB-030)** | **30** |

## Atradumi

### FB-001 - Manuālā pasūtījuma dzēšana bez paziņojuma

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:484-500` |
| **Scenārijs** | Operators apstiprina manuālā pasūtījuma dzēšanu; API atgriež kļūdu vai tīkls pārtrūkst. |
| **Risks** | Poga atkal aktīva, saraksts nemainās; operators domā, ka dzēsts. |
| **Ieteikums** | Pēc neveiksmes rādīt inline kļūdu vai īsu banneri latviski; `router.refresh()` tikai pēc `res.ok`. |
| **Teksts** | lēmums Claude/Nils |

### FB-002 - Mobilās izvēlnes saglabāšana serverī klusi neizdodas

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/mobile/MenuGrid.tsx:140-146` |
| **Scenārijs** | Lietotājs pārkārto PRO/IRISS izvēlnes ikonas; `PUT /api/admin/menu-layout` neizdodas. |
| **Risks** | Vietējā izkārtojums rādās, bet citā ierīcē paliek vecais; nav brīdinājuma. |
| **Ieteikums** | Diskrēts `role="status"` ziņojums vai atkārtota sinhronizācija ar kļūdas tekstu. |
| **Teksts** | lēmums Claude/Nils |

### FB-003 - Izvēlnes ielāde no servera bez kļūdas ziņas

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/mobile/MenuGrid.tsx:113-120` |
| **Scenārijs** | Pirmā ielāde: servera izkārtojums netiek nolasīts (tīkls), paliek localStorage. |
| **Risks** | Zems, ja ir lokālais kešs; operators neredz, ka kopīgotais izkārtojums nav atjaunināts. |
| **Ieteikums** | Vienreizējs netraucējošs hints vai ikona «nesinhronizēts». |
| **Teksts** | lēmums Claude/Nils |

### FB-004 - IRISS «Saites» panelis pazūd, ja ielāde neizdodas

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-saites/IrissSaitesPanel.tsx:27-36,91` |
| **Scenārijs** | `GET .../saite` neizdodas vai atgriež tukšu; komponents atgriež `null`. |
| **Risks** | Operators neredz ne sadaļu, ne kļūdu; domā, ka funkcija nav. |
| **Ieteikums** | Kļūdas stāvoklis ar «Mēģināt vēlreiz» un `role="alert"`. |
| **Teksts** | lēmums Claude/Nils |

### FB-005 - WhatsApp «nosūtīts» un saites izveide bez kļūdas atgriezeniskās saites

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-saites/IrissSaitesPanel.tsx:61-72,77-88` |
| **Scenārijs** | Pēc WhatsApp atvēršanas `POST` ar `action: sent` vai `create` neizdodas. |
| **Risks** | UI rāda veco statusu; statistika serverī neatjauninās, operators nezina. |
| **Ieteikums** | Īss kļūdas teksts pie pogām; statusa atjaunošana pēc `res.ok`. |
| **Teksts** | lēmums Claude/Nils |

### FB-006 - Maršruta šablona dzēšana bez `res.ok` pārbaudes

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx:63-68` |
| **Scenārijs** | «Dzēst» izsauc `DELETE`, pēc tam `reload()` neatkarīgi no atbildes. |
| **Risks** | Šablons joprojām sarakstā vai pazūd no UI, bet paliek serverī - pretrunīgs stāvoklis. |
| **Ieteikums** | Kā `CargoPlan` šablona dzēšanā: pārbaudīt `res.ok`, `setNotice` latviski. |
| **Teksts** | lēmums Claude/Nils |

### FB-007 - Pavadzīmju plātņu josla tukša bez brīdinājuma

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/useIrissWaybillPlateStrip.ts:47-48` |
| **Scenārijs** | Mobilie mērierī - aktīvo pavadzīmju `fetch` neizdodas. |
| **Risks** | Tukša josla kā «nav pavadzīmju», nevis «neizdevās ielādēt». |
| **Ieteikums** | Atšķirt `loaded && items.length===0` no kļūdas; diskrēts statuss. |
| **Teksts** | lēmums Claude/Nils |

### FB-008 - WhatsApp PDF: angļu/tehnisks `error.message` alertā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminWhatsAppPdfSendButton.tsx:74-76` |
| **Scenārijs** | PDF sagatavošana met izņēmumu ar angļu `message`. |
| **Risks** | Operators redz nesaprotamu tekstu vai stack fragmentu. |
| **Ieteikums** | Kartēt uz fiksētu LV tekstu; detaļas tikai konsolē/žurnālā. |
| **Teksts** | lēmums Claude/Nils |

### FB-009 - Konsultācijas darba zona: tā pati kā FB-008

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/ConsultationDetailWorkspace.tsx:482` |
| **Scenārijs** | WhatsApp PDF sagatavošana konsultācijā. |
| **Risks** | Kā FB-008. |
| **Ieteikums** | Kopīgs helperis latviskiem kļūdu tekstiem (bez produkta izmaiņām šajā solī - tikai aprakstīts). |
| **Teksts** | lēmums Claude/Nils |

### FB-010 - `window.alert` admin sarakstos un termiņos

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:976,989`; `AdminAuditDeadlineCell.tsx:66-78`; `AdminAuditResultColorControl.tsx:71-80`; `OrderDetailWorkspace.tsx:1162,7149` u.c. |
| **Scenārijs** | Kļūda pēc «Izpildīts», audita krāsas, valodas saglabāšanas, arhīva PDF. |
| **Risks** | Atšķiras no inline/notice citās PRO un IRISS sadaļās; sliktāka pieejamība, pārklāj mobilā tastatūru. |
| **Ieteikums** | Vienots inline vai toast slānis ar `role="alert"` / `role="status"`. |
| **Teksts** | lēmums Claude/Nils |

### FB-011 - Dīlera datu joslas `notice` bez ARIA

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminDealerDataJobStrip.tsx:362-363` |
| **Scenārijs** | Ielāde, atmaksa, ēnu režīms - `useDealerDataJobControls` `setNotice`. |
| **Risks** | Ekrāna lasītājs var neannoncēt svarīgu kļūdu (īss teksts, pelēks). |
| **Ieteikums** | `role="status"` kļūdām un panākumiem; sarkanā tonī kritiskām kļūdām. |
| **Teksts** | lēmums Claude/Nils |

### FB-012 - Loģistikas šablonu panelis: `notice` bez ARIA

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx:90` |
| **Scenārijs** | Neizdevās pievienot maršruta šablonu. |
| **Risks** | Kā FB-011. |
| **Ieteikums** | `role="alert"` pie kļūdas. |
| **Teksts** | lēmums Claude/Nils |

### FB-013 - Autoparks «Citi izdevumi»: kļūda bez `role`

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx:39,110` |
| **Scenārijs** | PATCH neizdodas vai sākotnējā ielāde neizdodas. |
| **Risks** | Kļūda redzama vizuāli, bet vājāk pieejamībai. |
| **Ieteikums** | `role="alert"` uz `.ap2-err`. |
| **Teksts** | lēmums Claude/Nils |

### FB-014 - Piedāvājuma «Aizpildīt»: autoparka saraksts klusi tukšs

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-piedavajumi/PdImportPanel.tsx:20-23` |
| **Scenārijs** | `GET .../cars` neizdodas; `setCars([])` bez `err`. |
| **Risks** | Operators domā, ka autoparkā nav auto. |
| **Ieteikums** | Atsevišķs ielādes/kļūdas teksts kā importa kļūdai. |
| **Teksts** | lēmums Claude/Nils |

### FB-015 - B2B maka žurnāls: ielādes kļūda = tukša sadaļa

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/b2b/B2bPartnerWalletLedger.tsx:26-31,37-46` |
| **Scenārijs** | Partneris atver žurnālu; `/api/partner/wallet` neizdodas. |
| **Risks** | Nekas netiek parādīts (nav «tukšs» un nav kļūdas). |
| **Ieteikums** | `t("ledgerLoadError")` ar `role="alert"` un «Mēģināt vēlreiz». |
| **Teksts** | lēmums Claude/Nils |

### FB-016 - «Komanda Aivaram»: API `error` tieši UI

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/IrissKomandaAivaramChat.tsx:121-123,141` |
| **Scenārijs** | Čata darbība atgriež `error` kodu vai angļu ziņu. |
| **Risks** | Tehniski kodi lietotājam. |
| **Ieteikums** | Kartēt zināmos kodus uz LV; noklusējums «Neizdevās nosūtīt.» |
| **Teksts** | lēmums Claude/Nils |

### FB-017 - Dropbox kļūda ar prefiksu un iespējamu angļu tekstu

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/IrissKomandaAivaramChat.tsx:532` |
| **Scenārijs** | Saglabāšana Dropbox neizdodas. |
| **Risks** | `Dropbox: ${json.error}` - angļu vai iekšējs kods. |
| **Ieteikums** | Vienots «Neizdevās saglabāt Dropbox.» |
| **Teksts** | lēmums Claude/Nils |

### FB-018 - Termiņa «Izpildīts»: servera `data.error` alertā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminAuditDeadlineCell.tsx:66-69` |
| **Scenārijs** | POST `/api/admin/audit-deadline-complete` atgriež JSON `error`. |
| **Risks** | Neapstrādāts servera lauks nonāk alertā. |
| **Ieteikums** | Tikai latviski kartētie teksti alerta vietā. |
| **Teksts** | lēmums Claude/Nils |

### FB-019 - Copilot panelis: HTTP statuss lietotājam

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminOrderCopilotPanel.tsx:656,782` |
| **Scenārijs** | Copilot vai apstiprināšana atgriež kļūdu. |
| **Risks** | `HTTP 502` u.tml. operatoram. |
| **Ieteikums** | Vienots «Pakalpojums īslaicīgi nav pieejams.» |
| **Teksts** | lēmums Claude/Nils |

### FB-020 - VIN reģistrs: HTTP statuss kļūdā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminVinRegistrySourceBlock.tsx:150` |
| **Scenārijs** | Avota ielāde neizdodas. |
| **Risks** | `Ielāde neizdevās (HTTP ${res.status})`. |
| **Ieteikums** | Latvisks teksts bez statusa koda. |
| **Teksts** | lēmums Claude/Nils |

### FB-021 - Pasūtījums: papildu PDF saglabāšana ar `data.error`

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:4726` |
| **Scenārijs** | Paziņojuma PDF saglabāšana neizdodas. |
| **Risks** | Neaprēts servera `error` lauks UI. |
| **Ieteikums** | Kartēt uz zināmiem LV tekstiem. |
| **Teksts** | lēmums Claude/Nils |

### FB-022 - Pretrunu žurnāla POST klusi (apzināts)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/OrderDetailWorkspace.tsx:2215-2217` |
| **Scenārijs** | Operators atzīmē pretrunu; UI atjauninās lokāli, žurnāla POST neizdodas. |
| **Risks** | Žurnāls trūkst, operators par to nezina; lokālais stāvoklis saglabājas pasūtījumā. |
| **Ieteikums** | Diskrēts «Žurnāls nesinhronizēts» vai atkārtots mēģinājums (ja žurnāls kļūst obligāts). |
| **Teksts** | lēmums Claude/Nils |

### FB-023 - Pasūtījuma «presence» klusi

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/useOrderPresence.ts:34` |
| **Scenārijs** | Fona sirdspuksts, ja neizdodas. |
| **Risks** | Zems; klīrenss logs var būt neprecīzs, operators nepamanīs. |
| **Ieteikums** | Atstāt kā fona darbu vai reizi stundā diskrēts žurnāls (nav UI obligāti). |
| **Teksts** | lēmums Claude/Nils |

### FB-024 - Saites kopēšana: clipboard neizdodas bez ziņas

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-saites/IrissSaitesPanel.tsx:45-50` |
| **Scenārijs** | «Kopēt» bez atļaujas vai nesecure kontekstā. |
| **Risks** | Poga paliek «Kopēt», ne «Neizdevās». |
| **Ieteikums** | Īss `role="status"` «Neizdevās nokopēt». |
| **Teksts** | lēmums Claude/Nils |

### FB-025 - «Nokopēts» displeja ilgumi atšķiras

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `iriss-saites/IrissSaitesPanel.tsx:48` (1600 ms); `iriss-autoparks-v2/ui.tsx:15` (1200 ms); `pd-actions.ts:33` (2500 ms); `IrissOfferImageSorter.tsx:218` (8000 ms) |
| **Scenārijs** | Panākuma atgriezeniskā saite pēc kopēšanas. |
| **Risks** | Dažās vietās paziņojums pazūd par ātru, citur aiztur UI ilgi. |
| **Ieteikums** | Vienots 2-3 s un `aria-live="polite"`. |
| **Teksts** | lēmums Claude/Nils |

### FB-026 - Auditu saraksts: vilkšana optimistiski, kļūda tikai `alert`

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminOrdersTable.tsx:968-977` |
| **Scenārijs** | Swipe «Izpildīts»; rollback ir pareizs, bet kļūda tikai alertā. |
| **Risks** | Konsekvence ar FB-010; mobilā slikta UX. |
| **Ieteikums** | Undo josla + inline kļūda tajā pašā rindā. |
| **Teksts** | lēmums Claude/Nils |

### FB-027 - Piedāvājuma saglabāšana: statuss ziņojumā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:354` |
| **Scenārijs** | PATCH neizdodas. |
| **Risks** | `Neizdevās saglabāt (404).` - HTTP kods tekstā. |
| **Ieteikums** | Kartēt statusus uz LV bez skaitļa. |
| **Teksts** | lēmums Claude/Nils |

### FB-028 - Sludinājumu sinhronizācija: `data.error` tekstā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/IrissSludinajumiListClient.tsx:497` |
| **Scenārijs** | Notīrīšanas darbība neizdodas. |
| **Risks** | Tehnisks `error` kopā ar statusu. |
| **Ieteikums** | Fiksēts latvisks teksts. |
| **Teksts** | lēmums Claude/Nils |

### FB-029 - Ziņu šablonu admin: neapstrādāts `data.error`

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/AdminMessageTemplatesPage.tsx:167,206,234` |
| **Scenārijs** | Saglabāšana, atjaunošana vai tests neizdodas. |
| **Risks** | Angļu vai iekšēji kodi `setErr`. |
| **Ieteikums** | Kartēt kļūdas; `details` tikai ja jau latviski validācijai. |
| **Teksts** | lēmums Claude/Nils |

### FB-030 - Admin pierakstīšanās: servera `data.error` tieši laukā

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `components/admin/LoginForm.tsx:39` |
| **Scenārijs** | Nepareiza parole vai servera kļūda. |
| **Risks** | Ja API atgriež angļu `error`, operators to redz (clienti parasti labāk kartēti). |
| **Ieteikums** | Serverī un klientā tikai LV `error` vērtības vai koda kartējums. |
| **Teksts** | lēmums Claude/Nils |

## Pozitīvi piemēri (īsumā)

- **PRO pasūtījuma darba zona:** `workspaceAutosaveStatus`, `AdminWorkspaceRevisionConflictBanner`, mobilā dokā «Nav saglabāts!».
- **Loģistika:** kravu plāna saglabāšana ar rollback un `role="status"` (`IrissLogistikaClient.tsx:872-883`).
- **Autoparks statuss sarakstā:** optimistiska UI ar rollback un `role="alert"` (`AutoparksV2List.tsx:82-98,201`).
- **Klientu checkout:** `ProvinPricingHero`, `ClientLinkForm` - validācija un `globalError` pirms navigācijas.

## 2. solis - izpildīts (2025-12-04)

- Kopīgs helpers: `lib/operator-action-feedback.ts` (`sanitizeOperatorMessage`, neitrāli LV teksti).
- **Salabots:** FB-001 … FB-009, FB-011 … FB-021, FB-024, FB-027 … FB-030 (sk. `lib/action-feedback-audit.test.ts`).
- **Atlikts (lēmums Claude/Nils):** FB-010 (`window.alert` aizstāšana), FB-022 (pretrunu žurnāls), FB-023 (presence), FB-025 (kopēšanas ilgumi), FB-026 (swipe inline).
- **`ACTION_FEEDBACK_KNOWN_DEBT_COUNT`:** `5` (atlikušie todo).

Testa fails: `lib/action-feedback-audit.test.ts`, `lib/operator-action-feedback.test.ts`.