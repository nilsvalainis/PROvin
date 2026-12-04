# Audits: dzēšana, miskaste un atjaunošana (PROVIN / IRISS / B2B admin)

1. solis (2026-12-04): tikai inventarizācija un parāds testos. **Koda uzvedību šajā solī nemainām.**

Saistītie mehānismi (esošie, nedublēt):

- RBAC: `requireIrissSectionApi`, `requireIrissLogisticsApi`, `requireAdminOnlyApi`, `getAdminSession`, `logisticsCabinetWriteForbidden` u.c. (`lib/staff-auth.ts`, `lib/iriss-logistics-access.ts`).
- PROVIN pasūtījumu foto: `deletedPhotoIds` / `stripDeletedPhotos` (`lib/admin-photo-tombstones.ts`).
- Admin izmaiņu vēsture: `recordAdminChangeHistory` (`lib/admin-change-history-store.ts`), loģistikas kabinets: `appendCabinetAudit` (`lib/iriss-logistics-cabinet-store.ts`), IRISS darbinieki: `appendAudit` (`lib/staff-store.ts`).

Legenda: **droši** = apzināta vai pietiekami aizsargāta šī brīža uzvedība; **lēmums** = prasa Nila/Claude lēmumu pirms uzvedības maiņas (hard↔soft, termiņi, purge).

| ID | Fails:rinda | Entītija | Scenārijs | Risks | Ieteikums | D statuss |
| --- | --- | --- | --- | --- | --- | --- |
| DEL-001 | `lib/iriss-piedavajumi-store.ts:177-190` | IRISS PD piedāvājums (`/p/d/`) | `deleteIrissPd` neatgriezeniski dzēš JSON, indeksu, tokena karti un lēmumu; nav `deletedAt` / miskaste. | Tajā pašā admin jomā IRISS **pasūtījumi** ir soft delete (`deletedAt` + Miskaste + restore). Operatori jauc modeļus; nav vienotas atjaunošanas. | **Lēmums:** vai PD jāievieš soft delete + miskaste, vai dokumentēt kā apzinātu hard delete (tikai PD). | lēmums |
| DEL-002 | `app/api/admin/iriss-piedavajumi/[id]/route.ts:258-269` | IRISS PD API DELETE | Tāds pats hard delete kā DEL-001; tiesības `requireIrissSectionApi("pasutijumi")` + `irissPdViewerCanDelete`. | Kļūdaina dzēšana nav atgriezena; saite pārstāj strādāt uzreiz (paredzēts, bet atšķiras no pasūtījuma miskastes). | UI/API komentāros skaidrot «neatgriezeniski»; vai saskaņot ar DEL-001 lēmumu. | lēmums |
| DEL-003 | `lib/iriss-pasutijumi-store.ts:1591-1616` | IRISS pasūtījums | Soft delete: `markIrissRecordDeleted`; restore: `restoreIrissRecord` + `POST .../restore`. Saraksts: Miskaste (`IrissPasutijumiListClient`). | Datu ieraksts un Blob paliek; nav automātiska **galīgā** iztīrīšana pēc X dienām (miskaste var augt bez robežas). | **Lēmums:** vai vajag purge cron + «iztukšot miskasti», vai miskaste uz visiem laikiem ir OK. | lēmums |
| DEL-004 | `lib/iriss-pasutijumi-store.ts:1316-1341` | IRISS pasūtījums (audits) | Dzēšot/restore, `writeIrissPasutijums` → `rememberIrissOrderHistory` (ja mainās snapshot). | DELETE/restore API nepadod `historyBy` / `historyAction: "restore"`; žurnālā viss var būt kā parasts `save`. | Papildināt API, lai `by` = operators un restore = `action: "restore"` (esošais kanāls, nedublēt jaunu žurnālu). | droši |
| DEL-005 | `lib/iriss-pasutijumi-list-row.ts:157-160` | IRISS saraksta skaitītāji | `countIrissListStatuses` neizfiltrē `deletedAt`; komentārs saka «bez Miskastes», bet funkcija to neuzliek. | Ja kāds cits callers padotos rindas ar `deletedAt`, posmu skaitītāji būs pārspīlēti. Šobrīd UI lieto `liveRows` (`IrissPasutijumiListClient.tsx:390-392`). | Funkcijā vai dokumentācijā skaidri filtrēt izdzēstos, vai pārsaukt/guardot tikai «live» rindām. | droši |
| DEL-006 | `lib/marketplace/auto-load.ts:122-125` | IRISS marketplace cron | `isMarketplaceAutoOrderActive` → `isIrissPasutijumsSearchOn` (izdzēstiem false). | Miskastē esošs pasūtījums netiek auto ielādēts (pareizi). | Uzturēt kā acceptance kritēriju testos; nekādas izmaiņas bez lēmuma. | droši |
| DEL-007 | `lib/iriss-piedavajumi-store.ts:177-190` | PD blob foto | Dzēšot PD, netiek iterēti `photos` (URL / dropbox `ref`); tiek dzēsts tikai galvenais ieraksta fails. | Ja nākotnē vairāk uploadētu uz Blob, paliks bāreņi; šodien galvenokārt ārējie URL. | Pirms Blob-first PD foto: purge kopā ar DELETE vai soft delete. | lēmums |
| DEL-008 | `lib/iriss-autoparks-store.ts:434-443` | Autoparks auto (v1 istaba) | `deleteAutoparksCar` hard delete: izmet auto, failus, piezīmes, tāmi, notikumus no JSON. | Komentārs: **failu saturs krātuvē paliek** (nav saites) - Blob/Dropbox bāreņi. | **Lēmums:** opcijas «tīrīt Blob» / retention job vai apzināti atstāt (backup). | lēmums |
| DEL-009 | `lib/iriss-autoparks-store.ts:574-585` | Autoparks fails | `softDeleteAutoparksFile` tikai `deletedAt`; nav restore API; `findAutoparksFile` slēpj dzēstos. | Soft-deleted metadati paliek bez termiņa; atjaunošana tikai ar roku JSON (nav admin UI). | **Lēmums:** restore + miskaste UI vai dokumentēt kā «izņemts no saraksta». | lēmums |
| DEL-010 | `app/api/admin/iriss-logistics/autoparks/files/[fileId]/route.ts:79-89` | Autoparks fails API | DELETE → soft delete; `appendCabinetAudit` **nav** (tikai autoparks `events`). | Mazāks audit trail nekā loģistikas dokumentiem; tiesības loģistikas API + summas aizliegums. | Apsvērt `appendCabinetAudit` vai esošo `events` kā pietiekamu (lēmums). | lēmums |
| DEL-011 | `lib/iriss-logistics-cabinet-store.ts:345-351` | Loģistikas kabineta dokuments | `softDeleteCabinetDocument`; GET bytes filtrē `!deletedAt`. | Nav restore ceļa; `blobPath` un fails paliek. | **Lēmums:** restore API/UI + opcija purge vecajiem `deletedAt`. | lēmums |
| DEL-012 | `app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/[fileId]/route.ts:87-96` | Iegādes dokuments (v2) | Komentārs: «soft-delete, atgūstams»; pēc soft delete tiek `deleteIegadeDocumentFromStock` (Dropbox). | PROVIN admin restore nav; atgūšana tikai Dropbox «Deleted files». Maldinošs teksts operatoriem. | Labot copy vai ieviest restore; saskaņot ar DEL-011. | lēmums |
| DEL-013 | `app/api/admin/iriss-logistics/documents/[id]/route.ts:42-68` | Kabineta dokuments API | Soft delete + `appendCabinetAudit` action `delete` detail `soft`. | Labs paraugs audita ziņā; restore trūkst (sk. DEL-011). | Paturēt audit; pievienot restore atsevišķā solī. | droši |
| DEL-014 | `lib/iriss-pavadzimes-delete.ts:8-9` `lib/iriss-pavadzimes-store.ts:559-573` | IRISS pavadzīme | Hard delete no indeksa + PDF Blob; **tombstone** `deleted[]` max 500; Dropbox/CSDD neaiztiek. | Pēc 500 jaunākajām atzīmēm vecā id/numurs var krist ārā → Dropbox sync teorētiski var atjaunot ierakstu. | **Lēmums:** palielināt/glabāt tombstone citā store vai periodic reconcile. | lēmums |
| DEL-015 | `app/api/admin/iriss-pavadzimes/[id]/route.ts:137-164` | Pavadzīme API DELETE | Tikai `requireAdminOnlyApi`; `recordAdminChangeHistory` pēc dzēšanas. | Derīgu aktīvu pavadzīmi bloķē (`waybillDeleteBlocked`) - labi. Nav miskastes UI (hard + tombstone). | Dokumentēt atšķirību no pasūtījumu miskastes; tombstone politika (DEL-014). | droši |
| DEL-016 | `lib/iriss-logistics-store.ts:606-612` | Loģistikas pasūtījums (manual) | `removeManualLogisticsOrder` hard delete tikai `source === manual`. | Izsoļu/privātie netiek aiztikti - labi. Nav miskaste. | **Lēmums:** vai manual auto vajag soft delete. | lēmums |
| DEL-017 | `lib/b2b-partner-store.ts:542-550` `app/api/admin/partners/[id]/route.ts:70-78` | B2B partneris | Hard delete no `partners` masīva; `deleteB2bCreditWallet`. | Manuālie PRO pasūtījumi ar `partnerId` var palikt (nederīgs id); nav `recordAdminChangeHistory`. | Rādīt «partneris dzēsts» adminā vai soft archive; audit ieraksts (esošais kanāls). | lēmums |
| DEL-018 | `lib/admin-manual-orders.ts:331-342` `app/api/admin/manual-orders/route.ts:196-211` | PRO manuālais pasūtījums | Hard delete no indeksa; apstiprinājums UI «nav atgriezeniska». | Nav saistīts ar Stripe pasūtījumu dzēšanu (tikai manuālais ieraksts). Nav change-history. | Pievienot audit ierakstu vai atstāt ar dokumentētu hard delete. | droši |
| DEL-019 | `lib/admin-source-block-photo-store.ts:200-216` | PRO audits foto | DELETE uzreiz dzēš Blob/FS; draftā paralēli `deletedPhotoIds` tombstones. | Ja saglabāšana neizdodas pēc DELETE vai local restore bez tombstones, var būt broken image vai «mirušas» atsauces. | Uzturēt K1 testus; apsvērt «tombstone vispirms, blob pēc successful persist». | droši |
| DEL-020 | `app/api/admin/consultation-slot-photo/route.ts:125-156` `lib/admin-consultation-photo-fs.ts:61-67` | Konsultācijas foto | Hard FS delete; nav `deletedPhotoIds` analogs konsultācijas draftam. | Tas pats kā DEL-019 profils konsultāciju slotiem. | **Lēmums:** vai kopēt tombstone modeli no PRO workspace. | lēmums |
| DEL-021 | `lib/iriss-scan-store.ts:475-500` | IRISS SCAN | Hard delete Blob/FS + noņem no list index. | Nav miskaste/atjaunošana. | **Lēmums:** vai SCAN vajag soft delete. | lēmums |
| DEL-022 | `lib/staff-store.ts:600-626` | IRISS darbinieks | Hard delete + `appendAudit` (`user_deleted`); sessions/invites īsas. | Apzināts (PR #644): atkārtota ielūguma e-pasts. Nav miskaste. | Paturēt; dokumentēts testā `staff-store.test.ts`. | droši |
| DEL-023 | `lib/auction-archive-offer-store.ts:444-454` | PRO izsoles arhīva piedāvājums | `deleteAuctionArchiveOffer` dzēš doc/token/photo kopijas; **workspace** izsoļu bloks paliek. | UI brīdina; klients saite vairs nedarbojas. Nav saistīts ar pasūtījuma dzēšanu. | Paturēt; opcijā tīrīt arī workspace bloku (lēmums produktā). | droši |
| DEL-024 | `app/api/admin/b2b-demo/tenants/[tenantId]/route.ts:12-23` `lib/b2b-demo-repository.ts:206-251` | B2B demo tenants | Hard delete tenant + order index (in-memory/repo). | Tikai demo vide; production partneri atsevišķi (DEL-017). | Demo: OK hard delete; dokumentēt atdalījumu. | droši |

## Kas šobrīd izskatās sakārtots (īsumā)

- IRISS pasūtījums miskastē: meklēšana, marketplace cron, klienta `/p/` saites, listing sync izmanto `isIrissRecordDeleted` / `isIrissPasutijumsSearchOn`.
- Saraksta PDF / eksporta filtrs: `isIrissRecordActiveForListPdf` (`lib/iriss-pasutijumi-list-overview.ts:70-74`).
- Loģistikas kabinets UI filtrē `!deletedAt` (`IrissLogistikaCabinet.tsx:364-366`).
- Pavadzīmju Dropbox sync respektē tombstones (`isWaybillTombstoned`).

## Nākamie soļi (ārpus šī PR)

1. Prioritizēt **lēmums** rindas (DEL-001, DEL-003, DEL-008-012, DEL-014, DEL-017, DEL-020, DEL-021).
2. Katram lēmumam atsevišķs mazs PR ar uzvedības testiem (`tests-behavior-first.mdc`).
3. Nav automātiska merge/deploy šai audita fāzei.

Testu parāds: `lib/trash-restore-audit.test.ts` (`TRASH_RESTORE_KNOWN_DEBT_COUNT`).