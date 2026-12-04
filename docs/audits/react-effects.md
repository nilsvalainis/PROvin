# React efektu higiēna un klienta atmiņa (1. solis)

Datums: 2026-12-04. Apjoms: `components/`, `app/` (bez produkta koda labojumiem šajā PR). Tests: `lib/react-effects-audit.test.ts`, konstante `REACT_EFFECTS_KNOWN_DEBT_COUNT` (= 20).

Metodika: statisks `rg` inventārs (efekti, taimerji, listeneri, observeri, blob URL, rAF), izlase ar rokas pārbaudi admin/IRISS kritiskajos ceļos (badge, loģistika, Komanda Aivaram). Nav reālu tīkla izsaukumu auditā.

## Kopsavilkums (saskaitījumi)

| Signāls | Skaitlis (`components/` + `app/`) |
| --- | ---: |
| `useEffect` / `useLayoutEffect` | 641 |
| `setInterval` | 43 |
| `setTimeout` | 174 |
| `addEventListener` | ~250+ |
| `visibilitychange` / `visibilityState` | 18 faili (galvenokārt admin) |
| `IntersectionObserver` | 22 |
| `ResizeObserver` | 12 |
| `MutationObserver` | 7 (+ `lib/provin-userscript-presence.ts`) |
| `URL.createObjectURL` | 18 (components + lib konsultācijas) |
| `requestAnimationFrame` | 32 |
| `eslint-disable` `react-hooks/exhaustive-deps` | 42 rindas 39 failos |
| EventSource / WebSocket | 0 |
| Zināmais parāds (RE-001..020) | 20 (`REACT_EFFECTS_KNOWN_DEBT_COUNT`) |

## Kritēriji un prioritātes

| Kods | Jēga |
| --- | --- |
| **P1** | Fona tīkla darbs vai smaga atmiņa paslēptā cilnē; augsts risks operatora sesijā |
| **P2** | Stale closure, unmount bez abort, observeri/blob patterni, kas ar laiku sūro |
| **P3** | Kosmētiski pulksteņi, public lapas, zema ietekme |

## Atradumi (tabula)

| ID | P | Kategorija | Vieta | Problēma | Ieteikums |
| --- | --- | --- | --- | --- | --- |
| RE-001 | P1 | Polling bez visibility | `components/admin/IrissOrderRoom.tsx:1080` | `refreshOfferLinks()` ik 20 s arī paslēptā cilnē | Kopēt `visibilityState` + `visibilitychange` kā `IrissKomandaAivaramChat.tsx:303-312` |
| RE-002 | P1 | Polling bez visibility | `components/admin/AdminTraficomFiAutoPanel.tsx:86` | `load()` ik 2-5 s | Pauzēt intervalu, kad `document.hidden` |
| RE-003 | P1 | Polling bez visibility | `components/admin/AdminQuickEvalAutoPanel.tsx:60` | `router.refresh()` ik 8 s | Pauzēt vai apvienot ar `visibilitychange` |
| RE-004 | P1 | Polling bez visibility | `components/admin/AdminQuickEvalDetail.tsx:387` | `router.refresh()` ik 4 s, kamēr `pending` | Tas pats; max 20 iterācijas jau ir, bet fonā joprojām sit |
| RE-005 | P1 | Polling bez visibility | `components/admin/AdminCsddPaidReportButton.tsx:149,300,359,360` | Vairāki `setInterval` ar `fetch` / `tick` | Viena kopīga `useVisibleInterval` palīgfunkcija |
| RE-006 | P1 | Polling bez visibility | `AdminAutodnaAutoPanel.tsx:142`, `AdminEcsddAutoPanel.tsx:81`, `AdminLtabAutoPanel.tsx:63`, `AdminCarVerticalAutoPanel.tsx:99` | Avotu `load()` ik 5-10 s | Kopīgs hooks paraugs ar visibility |
| RE-007 | P1 | Polling bez visibility | `components/admin/useActiveBgJob.ts:47` | `setTimeout` ķēde sekojošam `fetchOrderBgJobs` bez `visibilityState` | Kad `hidden`, apturēt ķēdi; atjaunot uz `visible` |
| RE-008 | P1 | Polling bez visibility | `components/admin/AdminOrderVinScanCard.tsx:200` | `tick()` ik 4 s | Visibility pārbaude pirms `fetch` |
| RE-009 | P1 | Polling bez visibility | `components/admin/AdminCarfaxSourceBlock.tsx:439` | `refresh()` ik 60 s | Pauzēt fonā |
| RE-010 | P1 | Polling bez visibility | `components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx:373` | `onReload()` ik 4 s līdz 15 reizēm | Pauzēt fonā vai tikai redzamā cilnē |
| RE-011 | P2 | setState pēc unmount | `components/admin/useDealerDataJobControls.ts:116-124` | `fetch` → `setMarksState` bez `cancelled` | `let cancelled` + early return `.then` |
| RE-012 | P2 | Stale closure | `components/admin/OrderDetailWorkspace.tsx:4157` | `eslint-disable` workspace hydrate | Dokumentēt invarianti vai sašaurināt deps ar ref |
| RE-013 | P2 | Stale closure | `components/admin/IrissPasutijumsEditor.tsx:827,930` | `eslint-disable` autosave / backup | Ref uz jaunāko `save` kā `PiedavajumsDetail` |
| RE-014 | P2 | Liels state | `components/admin/IrissSludinajumiListClient.tsx` | Pilns sludinājumu payloads klientā | Paginācija / virtualizācija / atbrīvot neaktuālos |
| RE-015 | P2 | Liels state | `components/admin/OrderDetailWorkspace.tsx` (~4600, ~4878) | Portfolio `Blob` + `blobUrl` masīvi | Esošs revoke ir; pārskatīt maks. vienlaicīgo skaitu |
| RE-016 | P2 | Smags observers | `lib/use-live-element-by-id.ts:38-39` | `MutationObserver` uz `document.body` subtree | Sašaurināt root (konkrēts konteiners) |
| RE-017 | P3 | objectURL | `IrissPasutijumsEditor.tsx` u.c. | `revokeObjectURL` tikai pēc `setTimeout` (120 s) | `useEffect` cleanup + īsāks delay pēc navigācijas |
| RE-018 | P3 | Produkta izvēle | vairāki `setNow`/`badgeNow` intervāli | Pulkstenis turpina `setState` fonā (bez tīkla) | **lēmums Claude/Nils** - vai pauzēt |
| RE-019 | P3 | Produkta izvēle | badge / offer-links biežums | RE-001, `AdminSidebar.tsx:333`, `ProMobileMenuHome.tsx:106` | **lēmums Claude/Nils** par intervāliem |
| RE-020 | P3 | Produkta izvēle | `useOrderPresence.ts:37` | Heartbeat 20 s; `beat` izlaiž `fetch`, bet timers sit | **lēmums Claude/Nils** (iet uz visibility-only?) |

### Kas jau ir labi (references)

| Paraugs | Vieta | Ko dara |
| --- | --- | --- |
| Visibility + tīkls | `components/admin/useOrderPresence.ts:21-45` | `beat` neiet uz serveri, kad `hidden`; `visibilitychange` atjauno |
| Aivars / pavadzīmes rinda | `components/admin/IrissKomandaAivaramChat.tsx:297-313` | Intervāls tikai redzamā cilnē + fokuss atgriežoties |
| Admin badge polling | `components/admin/AdminSidebar.tsx:320-358` | `visibilityState` + refcount `badgePollRefs` (StrictMode drošāk) |
| PRO mobilā mājas badge | `components/admin/ProMobileMenuHome.tsx:84-113` | `off` karogs + visibility + 60 s poll tikai redzamā |
| Dīlera datu darbs | `components/admin/useDealerDataJobControls.ts:127-134` | Pending darbā - load tikai `visible` |
| Fona darbi | `components/admin/AdminBgJobsBanner.tsx:74-82` | Poll tikai aktīvu darbu laikā un tikai `visible` |
| Scroll lock refcount | `lib/admin-scroll-lock.ts:51-76` | `acquireAdminScrollLock` vairākiem pārklājumiem |
| Userscript novērošana | `lib/provin-userscript-presence.ts:181-204` | `MutationObserver` + ping interval ar `stopPing` cleanup |
| Blob revoke (portfolio) | `components/admin/AdminListingAnalysisPhotos.tsx:360-365` | `useEffect` return revokes preview map |
| Scanner lapas | `components/admin/iriss-autoparks-v2/Scanner.tsx:70` | `useEffect` return `revokeObjectURL` visām lapām |

### StrictMode / dubulti listeneri

- `AdminSidebar` `useBadgeUrlPolling` izmanto globālu `badgePollRefs` skaitītāju, lai StrictMode dubultais mount neuzturētu divus intervālus (laba prakse).
- Tipiski `useEffect` ar `return () => removeEventListener` ir StrictMode droši (mount/unmount/mount), ja nav ārēja globāla stāvokļa bez refcount.
- `lib/provin-userscript-presence.ts` un `lib/admin-scroll-lock.ts` izmanto moduļa līmeņa stāvokli ar apzinātu refcount/settle (jātestē pēc izmaiņām).

## Inventārs: `setInterval` (pilns, `components/` + `app/`)

- `components/GoogleAdsPurchaseConversion.tsx:40`
- `components/MetaPixel.tsx:20`
- `components/MetaPurchaseConversion.tsx:39`
- `components/admin/AdminAuditDeadlineTickProvider.tsx:13`
- `components/admin/AdminAutodnaAutoPanel.tsx:142`
- `components/admin/AdminBgJobsBanner.tsx:77`
- `components/admin/AdminBgJobsOrderLog.tsx:31`
- `components/admin/AdminCarVerticalAutoPanel.tsx:99`
- `components/admin/AdminCarfaxSourceBlock.tsx:439`
- `components/admin/AdminCsddPaidReportButton.tsx:149`
- `components/admin/AdminCsddPaidReportButton.tsx:300`
- `components/admin/AdminCsddPaidReportButton.tsx:359`
- `components/admin/AdminCsddPaidReportButton.tsx:360`
- `components/admin/AdminEcsddAutoPanel.tsx:81`
- `components/admin/AdminLtabAutoPanel.tsx:63`
- `components/admin/AdminOrderVinScanCard.tsx:200`
- `components/admin/AdminQuickEvalAutoPanel.tsx:60`
- `components/admin/AdminQuickEvalDetail.tsx:387`
- `components/admin/AdminSidebar.tsx:333`
- `components/admin/AdminTraficomBrowserCodeForm.tsx:39`
- `components/admin/AdminTraficomFiAutoPanel.tsx:86`
- `components/admin/IrissKomandaAivaramChat.tsx:303`
- `components/admin/IrissMobileMenuHome.tsx:38`
- `components/admin/IrissOfferDeadlineField.tsx:28`
- `components/admin/IrissOrderRoom.tsx:1080`
- `components/admin/IrissOrderRoomHitCard.tsx:79`
- `components/admin/IrissPasutijumiListClient.tsx:192`
- `components/admin/IrissPavadzimesListClient.tsx:317`
- `components/admin/IrissVpnControl.tsx:37`
- `components/admin/IrissWaybillGauges.tsx:128`
- `components/admin/IrissWaybillGauges.tsx:152`
- `components/admin/IrissWaybillMobileForm.tsx:161`
- `components/admin/OrderDetailWorkspace.tsx:1308`
- `components/admin/OrderDetailWorkspace.tsx:4547`
- `components/admin/ProMobileMenuHome.tsx:106`
- `components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx:373`
- `components/admin/iriss-autoparks-v2/AutoparksV2Waybill.tsx:69`
- `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:166`
- `components/admin/useDealerDataJobControls.ts:130`
- `components/admin/useOrderPresence.ts:37`
- `components/home/v6/HomeCaseTimeline.tsx:77`
- `components/promo/BlackFridayB.tsx:52`
- `components/promo/BlackFridayPromo.tsx:40`

**Piezīme:** rindas ar `visibilityState` pārbaudi intervālā vai atsevišķā `visibilitychange` listenerī: `IrissKomandaAivaramChat`, `AdminSidebar`, `ProMobileMenuHome`, `IrissMobileMenuHome`, `IrissVpnControl`, `IrissWaybillGauges`, `AutoparksV2Waybill`, `useDealerDataJobControls`, `useOrderPresence`, `AdminBgJobsBanner`, `AdminBgJobsOrderLog` (daļēji).

## Inventārs: `URL.createObjectURL`

| Fails:rinda | Revoke / cleanup |
| --- | --- |
| `lib/consultation-photo-client-compress.ts:93` | Jā, error path |
| `components/admin/iriss-autoparks-v2/Scanner.tsx:74` | `useEffect` return |
| `components/admin/OrderDetailWorkspace.tsx:4600,4878` | Ref + replace revoke |
| `components/admin/PkdCommissionInvoiceTool.tsx:155` | `setTimeout` 60 s |
| `components/admin/IrissPasutijumsEditor.tsx:208,1690,1812,1906` | Daļēji delay 120 s |
| `components/admin/IrissMonthlyReportView.tsx:75` | Tūlīt pēc klikšķa |
| `components/admin/AdminWhatsAppPdfSendButton.tsx:52` | 1.5 s |
| `components/admin/DzintarzemeTameSection.tsx:77` | `setTimeout` + revoke |
| `components/admin/IrissListDrawer.tsx:207` | 4 s |
| `components/admin/AdminOrdersExportButton.tsx:47` | Tūlīt |
| `components/admin/AdminDealerSendExtraFiles.tsx:21,54` | `useEffect` + remove |
| `components/admin/AdminIrissOrdersExportButton.tsx:59` | Tūlīt |
| `components/admin/AdminDealerCheckPage.tsx:492` | Tūlīt |
| `lib/admin-open-window.ts:64` | 30 s |
| `components/admin/AdminAtraParbaudePage.tsx:475` | Tūlīt |

## Inventārs: observeri (izlase)

| Tips | Galvenās vietas |
| --- | --- |
| IntersectionObserver | `IrissStaggerShell.tsx`, `BlogRowsFx.tsx`, `IrissListingVirtualList.tsx`, `DocThumb.tsx`, `EuropeDotMap.tsx`, u.c. |
| ResizeObserver | `IrissStaggerShell.tsx`, `IrissLogistikaMap.tsx:280`, `AdminReportPreviewDialog.tsx:47`, `IrissListingVirtualList.tsx:75` |
| MutationObserver | `MobileEmptySourcesToggle.tsx:32`, `use-live-element-by-id.ts:38`, `provin-userscript-presence.ts:181` |

## Inventārs: `requestAnimationFrame` (izlase)

`IrissStaggerShell.tsx` (vairāki rAF + cancel cleanup), `BlogPostToc.tsx`, `AdminCollapsibleShell.tsx`, `OrderForm.tsx` (fokuss), `iriss-logistics-map-print.ts` (ar `cancelAnimationFrame` helper).

## `eslint-disable react-hooks/exhaustive-deps` (faili)

`OrderDetailWorkspace.tsx`, `IrissPasutijumsEditor.tsx`, `IrissSludinajumiListClient.tsx` (3×), `IrissKomandaAivaramChat.tsx`, `IrissLogistikaClient.tsx` (2×), `AdminVinScanPanel.tsx` (3×), `AdminAutoRecordsSourceBlock.tsx` (2×), `AdminDealerRiskNotice.tsx` (3×), `ConsultationDetailWorkspace.tsx`, `IrissWaybillMobileForm.tsx`, `PiedavajumsDetail.tsx`, `ProMobileMenuHome.tsx`, u.c. (kopā 39 faili).

Ieteikums 2. solim: katram izslēgumam pievienot īsu invarianta komentāru vai ref-pattern, lai samazinātu stale closure risku.

## Loģistika / IRISS / admin badge (vērtējums)

| Apgabals | Tīkla poll paslēptā cilnē | Piezīme |
| --- | --- | --- |
| Admin sidebar badge | Nē | `AdminSidebar.tsx:333-335` |
| PRO mobile home badge | Nē | `ProMobileMenuHome.tsx:106-108` |
| IRISS mobile menu tick | Nē | `IrissMobileMenuHome.tsx:35-38` |
| Komanda Aivaram chat | Nē | `IrissKomandaAivaramChat.tsx:303-305` |
| Loģistikas kabinets | Nav fetch intervāla | Tikai `nowMs` pulkstenis `:166` |
| Loģistikas klients (`IrissLogistikaClient`) | Nav globāla poll | Kārtošanas/atjaunošanas efekti pēc datu izmaiņām |
| Pasūtījumu saraksts badge laikam | Pulkstenis fonā | `IrissPasutijumiListClient.tsx:192` (RE-018) |

## Nākamie soļi (ārpus šī PR)

1. Kopīgs `lib/use-visible-interval.ts` (vai hooks) ar `document.visibilityState` + `visibilitychange`.
2. RE-001..RE-010 labojumi pēc prioritātes; produkta intervāli (RE-018..020) pēc Nila/Kārlis lēmuma.
3. RE-011..RE-013: abort karogi un ref-pattern autosaglabāšanā.
4. Eval: paplašināt `lib/react-effects-audit.test.ts` - katram RE-* `it` pēc labojuma (noņemt `todo`).

## Saistītie testi

- `lib/react-effects-audit.test.ts` - parāda reģistrs + palīgu smoke testi.
- `lib/admin-scroll-lock.test.ts`, `lib/provin-userscript-presence.test.ts`, `lib/use-live-element-by-id.test.ts`, `lib/admin-open-window.test.ts` - esošā uzvedība.