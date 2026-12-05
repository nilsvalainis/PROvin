# Debounce / throttle audits (PROVIN / IRISS admin)

Datums: 2026-12-04. Apjoms: admin meklēšana, URL filtri, VIN / numurzīmes lauki, autosave, `resize` / `scroll` klausītāji, Loģistika / karte, VIN SCAN.

**PR #1752 solis 2 (2026-12-04):** drošie „labot” atradumi izlaboti (flush, seq, passive, kopīgais `?q=` hooks). **Atlikušais parāds** (`DEBOUNCE_THROTTLE_KNOWN_DEBT_COUNT = 4`): DEB-010, DEB-020, DEB-031, DEB-032. DEB-011/012: atsevišķi taimeri (600/400 ms nemainīti), pievienots `pagehide`/unmount flush. Nav mainīti debounce intervāli, API, PDF, izskats.

Leģenda **lēmums**:

- **droši** - esošā uzvedība apzināta un pietiekama (vai labs paraugs).
- **lēmums** - dokumentēta atšķirība / konstantes, bez steidzama labojuma.
- **labot** - zināms risks vai tehniskā parāda vienotība; nākamais solis ar testiem.

## Konstantes (nevienots intervāls - nav kļūda, bet jāzina)

| Intervāls | Vieta |
| --- | --- |
| 300 ms | URL meklēšana (`?q=`) |
| 250 / 650 ms | Loģistikas adrese (Places / ģeokods) |
| 380 ms | IRISS pasūtījumu saraksta secības PUT |
| 400 ms | Lokālā rezerves kopija (pasūtījums, piedāvājums) |
| 600 ms | Konsultācija, formas melnraksts, loģistikas ģeokods |
| 700 ms | PRO admin piezīme |
| 800 ms | PRO `orderEdits`, sludinājumu atzīmes / izmaksas |
| 900 ms | IRISS pasūtījums, SCAN autosave |
| 1200 ms | Piedāvājuma detaļa autosave |
| 1500 ms | Loģistikas dzīvais maršruts |
| 3500 ms | PRO workspace servera PATCH |

Nav kopīga `lib/` helpera; vairums - `useEffect` + `setTimeout` + `useRef`.

---

## DEB-001

- **Fails:rinda** `components/admin/AdminGlobalSearch.tsx:146-186`
- **Risks** Servera meklēšana uz katru taustiņu.
- **Ieteikums** Saglabāt: 300 ms gaidīšana, `AbortController`, `alive` karodziņš.
- **Lēmums** **droši** (paraugs API meklēšanai).

## DEB-002

- **Fails:rinda** `components/admin/AdminOrdersSearchBar.tsx:32-40`, `components/admin/AdminOrdersTable.tsx:591-599`, `components/admin/AdminListingPeekMobileFilters.tsx:37-45`
- **Risks** Trīskāršots vienāds URL `?q=` debounce (400+ rindiņas kopā); izmaiņa vienā vietā viegli aizmirst pārējās.
- **Ieteikums** Kopīgs hooks, piem. `useDebouncedUrlQueryParam` (`lib/` vai `hooks/`), ar `first` ref un `router.replace`.
- **Lēmums** **labot** (refaktors, bez UX maiņas).
- **Statuss solis 2** izlabots (`hooks/useAdminDashboardOrderSearchQuery`, `lib/admin-dashboard-order-search-url.ts`).

## DEB-003

- **Fails:rinda** `components/admin/IrissPasutijumiListClient.tsx:400-405`, `716-743`
- **Risks** Nav (filtrē lokāli `localRows`).
- **Ieteikums** Nav servera debounce vajadzīgs; pēc DEB-002 nejauši nemainīt uz URL bez lēmuma.
- **Lēmums** **droši**.

## DEB-004

- **Fails:rinda** `components/admin/IrissScanListClient.tsx:67-104`, `254-268`
- **Risks** Nav tīkla uz katru taustiņu.
- **Ieteikums** - 
- **Lēmums** **droši**.

## DEB-005

- **Fails:rinda** `components/admin/iriss-logistika/IrissLogistikaClient.tsx:236-241`, `839-896`
- **Risks** Nav tīkla meklēšanā.
- **Ieteikums** - 
- **Lēmums** **droši**.

## DEB-006

- **Fails:rinda** `components/admin/IrissSludinajumiListClient.tsx:291-292`, `717-756`
- **Risks** Nav tīkla uz meklēšanas rakstzīmi (izņemot DEB-020).
- **Ieteikums** - 
- **Lēmums** **droši**.

## DEB-007

- **Fails:rinda** `components/admin/AdminVinScanPageClient.tsx:340-348`, `205-213`
- **Risks** CSDD numura lookup uz katru `onChange` (nav).
- **Ieteikums** Saglabāt `onBlur` / Enter; debounce tikai tad, ja nākotnē tiek pievienota live lookup.
- **Lēmums** **droši**.

## DEB-008

- **Fails:rinda** `components/admin/iriss-logistika/IrissAddressAutocomplete.tsx:40-87`
- **Risks** Sacensības starp atbildēm.
- **Ieteikums** Saglabāt `seq` + timeout cleanup; var pievienot `AbortController`, ja API to atbalstīs.
- **Lēmums** **droši**.

## DEB-009

- **Fails:rinda** `components/admin/IrissPasutijumiListClient.tsx:231-240`, `282-287`
- **Risks** Saraksta kārtojuma PUT var nepaspēt līdz 380 ms pēc pēdējās vilkšanas; unmount tikai `clearTimeout`, bez `flush`.
- **Ieteikums** `pagehide` / unmount: uzreiz `persistListOrder(latestOrderRef)` vai `sendBeacon` / sinhrons PUT.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`lib/iriss-list-order-persist-flush.ts`, `IrissPasutijumiListClient` pagehide/unmount).

## DEB-010

- **Fails:rinda** `components/admin/OrderDetailWorkspace.tsx:4297-4310`, `4554-4567`, `738`
- **Risks** Dubults servera debounce: efekts gaida `WORKSPACE_SERVER_AUTOSAVE_MS` (3500), tad `scheduleWorkspaceServerPatch` vēlreiz iestata 3500 ms taimeri. Praktiski līdz ~7 s; kompensē tikai 30 s piespiešana (4505-4514).
- **Ieteikums** Viens slānis: vai nu tikai `scheduleWorkspaceServerPatch`, vai `immediate` ceļš bez otrā taimera.
- **Lēmums** **labot** (lēna autosave, ne datu zudums, ja darbojas 30 s aizsargs).

## DEB-011

- **Fails:rinda** `components/admin/ConsultationDetailWorkspace.tsx:332-361`, `363-382`
- **Risks** Divi `useEffect` ar kopīgu `saveTimer` - viens 600 ms (`ws`), otrs 400 ms (`pdfVisibilityProp`); var pārtraukt viens otram saglabāšanu.
- **Ieteikums** Apvienot vienā debounce ar vienu intervālu un vienā `flush`.
- **Lēmums** **labot**.
- **Statuss solis 2** daļēji: atsevišķi `ws`/`pdf` taimeri (intervāli nemainīti), servera flush `pagehide`/unmount (`ConsultationDetailWorkspace`).

## DEB-012

- **Fails:rinda** `components/admin/ConsultationDetailWorkspace.tsx:302-306`, `353-382`
- **Risks** Nav `pagehide` / SPA navigācijas servera flush; tikai `beforeunload` -> localStorage.
- **Ieteikums** No PRO workspace parauga: `pagehide` + `keepalive` PATCH vai unmount flush.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`pagehide`, `visibilitychange`, `keepalive` persist).

## DEB-013

- **Fails:rinda** `components/admin/AdminOrderDetailView.tsx:324-357`, `391-421`, `454-467`
- **Risks** Paralēli `sendOrderEditsPatch` bez `seq` (ātrs lauku maiņu bursts); vecāka atbilde var atjaunināt `lastServerEditsRef` nepareizā secībā. Unmount `keepalive` un localStorage cleanup ir.
- **Ieteikums** Skaitītājs kā `AdminOrderNote` (`seqRef`) vai serializēt PATCH rindu.
- **Lēmums** **labot** (reti, bet dokumentēts FABLE konteksts `lib/admin-order-edits-persist.ts:90-94`).
- **Statuss solis 2** izlabots (`orderEditsPatchSeqRef`).

## DEB-014

- **Fails:rinda** `components/admin/AdminOrderNote.tsx:70-115`
- **Risks** Zems.
- **Ieteikums** Paraugs: debounce 700 ms, `seqRef`, `pagehide` + `keepalive`.
- **Lēmums** **droši**.

## DEB-015

- **Fails:rinda** `components/admin/IrissScanEditor.tsx:173-185`, `lib/iriss-scan-autosave.ts:3`
- **Risks** Unmount cleanup atceļ pending autosave bez flush; nav `pagehide`. Tikai `IrissUnsavedChangesGuard` nepārklāj SCAN lapu pilnībā.
- **Ieteikums** `beforeunload` / `pagehide` silent save; navigācijā - tas pats kā pasūtījumam.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`IrissScanEditor` flush hooks).

## DEB-016

- **Fails:rinda** `components/admin/IrissPasutijumsEditor.tsx:774-787`, `1950`, `1575-1585`
- **Risks** Debounce cleanup atceļ PATCH; iekšējā navigācija aizsargāta ar dialogu + `saveCurrentPage`. Ārējā cilnes aizvēršana - browser `beforeunload` tikai caur guard.
- **Ieteikums** Papildus `pagehide` flush (kā PRO piezīmei), ja operators aizver cilni <900 ms pēc izmaiņas.
- **Lēmums** **labot** (mazs logs, bet reāls).
- **Statuss solis 2** izlabots (`IrissPasutijumsEditor` pagehide/unmount).

## DEB-017

- **Fails:rinda** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:396-401`, `438-452`
- **Risks** 1200 ms autosave, nav `pagehide` / navigācijas flush; tikai offline `online` retry.
- **Ieteikums** `pagehide` silent save; saskaņot ar IRISS pasūtījuma paraugu.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`PiedavajumsDetail`).

## DEB-018

- **Fails:rinda** `hooks/useFormDraftAutosave.ts:31-43`, `components/admin/IrissOfferForm.tsx:347-351`
- **Risks** Tikai localStorage; unmount cleanup atceļ saglabāšanu bez pēdējā snapshot.
- **Ieteikums** `pagehide` / unmount: uzreiz `saveFormDraft`; vai sync flush ref.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`useFormDraftAutosave` unmount/pagehide flush).

## DEB-019

- **Fails:rinda** `components/admin/IrissSludinajumiListClient.tsx:435-468`, `507`
- **Risks** Zems pie `pagehide`; piezīmju atzīmes debounce 800 ms.
- **Ieteikums** Saglabāt `pagehide` flush; dokumentēt 800 ms.
- **Lēmums** **droši**.

## DEB-020

- **Fails:rinda** `components/admin/IrissSludinajumiListClient.tsx:396-408`
- **Risks** Izmaksu panelis PUT pēc 800 ms; bez `pagehide` (reti mainās).
- **Ieteikums** Opcionāli flush pie aizvēršanas, ja operators bieži maina un aizver.
- **Lēmums** **lēmums** (var atstāt).

## DEB-021

- **Fails:rinda** `components/admin/iriss-logistika/IrissLogistikaClient.tsx:107`, `349-383`, `402-415`, `297-311`
- **Risks** Dzīvais maršruts: debounce 1500 ms; atbilde tiek atmesta, ja `latestKey !== key`. Kravu plāna PUT ar `saveSeq`.
- **Ieteikums** Paraugs Loģistikai; nesamazināt `LIVE_ROUTE_DELAY_MS` bez API limita pārbaudes.
- **Lēmums** **droši**.

## DEB-022

- **Fails:rinda** `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:80-89`
- **Risks** Ģeokods 600 ms debounce bez `seq`; ātra adreses maiņa var pārrakstīt ar vecāku koordinātu.
- **Ieteikums** `seq` kā `IrissAddressAutocomplete`; vai atcelt iepriekšējo fetch.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`geoSeq`, `lib/async-request-generation.ts`).

## DEB-023

- **Fails:rinda** `components/admin/IrissAnchoredPopover.tsx:89-95`
- **Risks** `scroll` (capture) un `resize` bez `{ passive: true }` - mazs INP risks, kamēr popover vaļā.
- **Ieteikums** `passive: true` uz `resize`; scroll capture atstāt, ja `place()` nebloķē.
- **Lēmums** **labot** (zema prioritāte).
- **Statuss solis 2** izlabots (`passive: true` uz resize/scroll).

## DEB-024

- **Fails:rinda** `components/admin/AdminCollapsibleShell.tsx:85-86`, `components/admin/AdminOrderCopilotPanel.tsx:460-462`
- **Risks** `resize` bez passive / throttle; reti un viegls handler.
- **Ieteikums** `passive: true` vai `requestAnimationFrame` throttle.
- **Lēmums** **labot** (zema prioritāte).
- **Statuss solis 2** izlabots.

## DEB-025

- **Fails:rinda** `lib/use-visual-viewport-height.ts:16-19`
- **Risks** `visualViewport` `resize`/`scroll` bez passive; izmanto modāļiem ar tastatūru.
- **Ieteikums** Passive, ja specifikācija atļauj; handler jau viegls.
- **Lēmums** **labot** (zema prioritāte).
- **Statuss solis 2** izlabots.

## DEB-026

- **Fails:rinda** `components/admin/mobile/useHideOnScrollDown.ts:42-68`
- **Risks** Nav.
- **Ieteikums** Paraugs: capture `scroll`, `passive: true`, `STEP_PX` pret trīcēšanu.
- **Lēmums** **droši**.

## DEB-027

- **Fails:rinda** `components/iriss/IrissStaggerShell.tsx:113-118`, `348-349`
- **Risks** Nav; RO debounce 48 ms + passive scroll.
- **Ieteikums** - 
- **Lēmums** **droši**.

## DEB-028

- **Fails:rinda** `components/admin/OrderDetailWorkspace.tsx:4416-4471`, `4283-4295`
- **Risks** Nav (labs navigācijas flush).
- **Ieteikums** Izmantot kā paraugu DEB-012, DEB-015, DEB-017.
- **Lēmums** **droši**.

## DEB-029

- **Fails:rinda** `components/admin/vin-scan-v4/useVinScanTraficom.ts:82-86`, `components/admin/vin-scan-v4/useVinScanSmartId.ts:90-96`
- **Risks** Aptauja ar `setTimeout` bez abort; VIN maiņa / atspējošana var uz īsu brīdi parādīt iepriekšējā VIN stāvokli.
- **Ieteikums** `alive` / abort pie `vin` dependency; vai ignorēt atbildi pēc `enabled` izslēgšanas.
- **Lēmums** **labot**.
- **Statuss solis 2** izlabots (`vinGen`, `isStaleAsyncGeneration`).

## DEB-030

- **Fails:rinda** `components/admin/AdminOrdersSearchBar.tsx:68-75`
- **Risks** Mobilā meklēšana šajā komponentē nerenderējas (`null`); loģika dublēta `AdminOrdersTable` (DEB-002).
- **Ieteikums** Apvienot ar DEB-002 vai noņemt mirušo zaru.
- **Lēmums** **labot** (koda hygiene).
- **Statuss solis 2** izlabots (kopīgais hook; mirušais mobilais zars noņemts no `AdminOrdersSearchBar`).

## DEB-031

- **Fails:rinda** `components/admin/iriss-logistika/IrissLogistikaClient.tsx:358-373`
- **Risks** `routeInflight` tiek notīrīts pirms `latestKey` pārbaudes; paralēli requesti vienam `bucket` iespējami, ja lietotājs spiež "Sastādīt" atkārtoti.
- **Ieteikums** Sekvence uz bucket (kā `saveSeq`) vai ignorēt novecojušas atbildes pēc `key`.
- **Lēmums** **lēmums** (daļēji jau ar `latestKey`; pilnīga serializācija - ja redzamas kļūdas).

## DEB-032

- **Fails:rinda** `lib/admin-workspace-persist-client.ts` + `lib/admin-workspace-persist-queue.ts`
- **Risks** Servera PATCH serializēts rindā; sacensību kontrole labāka nekā atsevišķi IRISS autosave.
- **Ieteikums** IRISS / piedāvājumu PATCH harmonizēt ar līdzīgu rindu vai `seq`, nevis jauni ad-hoc taimeri.
- **Lēmums** **lēmums** (arhitektūras virziens nākamajam solim).

---

## Kopsavilkums

- **Solis 2 izlabots**: DEB-002, 009, 011 (daļēji, bez intervālu maiņas), 012, 013, 015-018, 022, 023-025, 029, 030.
- **Atlikušs parāds (4)**: DEB-010 (dubults servera debounce), DEB-020 (lēmums), DEB-031, DEB-032 (lēmums / arhitektūra).
- **Paraugi (neātri mainīt)**: DEB-001, DEB-008, DEB-014, DEB-021, DEB-026, DEB-027, DEB-028.

Nākamais solis: DEB-010 pēc skaidra lēmuma; harmonizācija ar `admin-workspace-persist-queue` (DEB-032), ja Nils apstiprina.