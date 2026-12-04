# AUDITS 1. solis: destruktīvās un masveida darbības

Datums: 2026-12-04. Produkta kods nav mainīts; šis dokuments ir tikai inventarizācija admin / IRISS / B2B jomā.

## Metodika

Katram atklājumam pārbaudīts: (1) UI apstiprinājums, (2) servera tiesības (ne tikai paslēpta poga), (3) soft-delete / arhīvs / atsaukšana vai neatgriezeniska dzēšana, (4) audita žurnāls, (5) masveida darbībām - limits, daļējas kļūdas, idempotence, (6) iespējamie bāreņi (Blob, indeksi, saites).

**Smagums:** P1 = datu/finanšu zudums vai apietamas tiesības; P2 = trūkstošs audits vai nepietiekams apstiprinājums; P3 = zems / apzināts izņēmums.

## Kopsavilkums pa smagumiem

| Smagums | Skaits (atlikuši trūkumi) | Galvenie piemēri |
|---------|---------------------------|------------------|
| P1 | 0 | Labots: partnera hard delete un Copilot dzēšana iet uz `resource_deleted` |
| P2 | 2 | Reklāmu izdevumu rinda; kabineta piekļuves noteikums |
| P3 | 3 | Partnera sesijas logout bez auth; demoinstrumenti |

**Labāk aizsargāti:** IRISS pasūtījumu soft-delete + restore; pavadzīmes dzēšana tikai admin + derīguma pārbaude + `recordAdminChangeHistory`; sludinājumu saraksta notīrīšana ar `NOTĪRĪT`; Copilot `allowDestructive` vārteja; B2B bulk idempotence (`bulkKey`); personāla dzēšana ar `appendAudit`.

**Labojumi (2026-12-04):** `lib/admin-destructive-audit.ts` centrē `appendStaffAudit` ierakstus (B2B partneris, Copilot, PRO foto x8, manuālais pasūtījums, dīlera pārbaude, vin-memory, loģistikas šablons/driver-link/auction-source). Izsoļu avotiem pievienots `logisticsCabinetWriteForbidden`.

## Tabula (galvenās darbības)

| Darbība | Vieta (fails:rinda) | UI apstiprinājums | Servera aizsardzība | Atsaucamība | Audita žurnāls | Risks |
|---------|---------------------|-------------------|---------------------|-------------|----------------|-------|
| Manuālais pasūtījums - dzēst | `app/api/admin/manual-orders/route.ts:196` | `AdminOrdersTable.tsx` ~485 `window.confirm` | `getAdminSession()` (staff 401) | Hard | `resource_deleted` | P3 |
| B2B partneris - dzēst (+ maks) | `app/api/admin/partners/[id]/route.ts:70` | `AdminB2bPartnerEditForm.tsx` ~256 confirm | `getAdminSession()` | Hard (partner + `deleteB2bCreditWallet`) | `appendStaffAudit` `resource_deleted` (tikai `ptr_` id) | P3 |
| B2B partneris - atspējot | `app/api/admin/partners/[id]/route.ts:27` PATCH | Admin forma | `getAdminSession()` | Soft (`status: disabled`) | Nav | P3 |
| Dīlera pārbaude - dzēst | `app/api/admin/dealer-check/route.ts:180` | `AdminDealerCheckPage.tsx` ~432 | `getAdminSession()` | Hard + Blob | `resource_deleted` | P3 |
| Avota bloka foto - dzēst / visus | `app/api/admin/source-block-photo/route.ts:147` (+ analoga 8 maršruti) | Dažādi admin foto UI ar confirm | `getAdminSession()` + pasūtījuma piederība (source-block) | Hard (Blob/disk) | `recordProOrderPhotoDeletion` | P3 |
| Copilot - tabulas rindu dzēšana | `lib/admin-copilot-apply.ts:1051` | `AdminOrderCopilotPanel.tsx` ~1002 atsevišķa dzēšanas apstiprināšana | `getAdminSession()`; POST auto-skip, PUT ar `allowDestructive` | Hard (workspace dati) | `appendStaffAudit` + čats | P3 |
| Copilot čats - notīrīt | `app/api/admin/copilot/route.ts:266` | Panelī bez īpaša confirm (nav darba datu) | `getAdminSession()` | Hard (tikai čats) | Nav | P3 |
| Neapmaksāts - paslēpt atgādinājumu | `app/api/admin/unpaid-orders/.../hide/route.ts` POST | Nav izvēlēts | `getAdminSession()` | Soft | Nav | P3 |
| Vin memory - shard / ledger dzēst | `app/api/admin/vin-memory-archive/route.ts:53` | `AdminAuctionArchiveClient.tsx` confirm | `requireAdminOnlyApi()` | Hard | `resource_deleted` (VIN vai ledger) | P3 |
| Sludinājumu latest saraksts - notīrīt | `app/api/admin/iriss-listings/reset/route.ts:16` | `IrissSludinajumiListClient.tsx` confirm + `NOTĪRĪT` | `requireAdminOnlyApi()` | Hard (tikai `latest.json` auto saraksts) | `console.info` ~31 | P2 |
| IRISS pasūtījums - dzēst | `app/api/admin/iriss-pasutijumi/[id]/route.ts:122` | Modālis sarakstā/redaktorā | `requireIrissSectionApi("pasutijumi")` | **Soft** (`deletedAt`) | Status/field history | P3 |
| IRISS pasūtījums - atjaunot | `app/api/admin/iriss-pasutijumi/[id]/restore/route.ts:7` | Restore UI | `requireIrissSectionApi("pasutijumi")` | Atceļ soft-delete | History | P3 |
| Piedāvājums (PD) - dzēst | `app/api/admin/iriss-piedavajumi/[id]/route.ts:259` | `irissPdDeleteConfirm` / detail | Section + `irissPdViewerCanDelete` | Hard (ieraksts + lēmuma faili) | PD history PATCH ceļos | P2 |
| Piedāvājums - atcelt darījumu | `app/api/admin/iriss-piedavajumi/[id]/route.ts:230` PATCH | Confirm approve/decline | Admin viewer | Soft/status | `appendIrissPdHistory` | P3 |
| Pavadzīme - dzēst no indeksa | `app/api/admin/iriss-pavadzimes/[id]/route.ts:137` | Delete dialogs + stop flow | **`requireAdminOnlyApi()`**; bloķē aktīvu | Hard (indekss + PDF Blob; CSDD/Dropbox netiek dzēsts) | `recordAdminChangeHistory` ~156 | P3 |
| Pavadzīme - pārtraukt (CSDD) | `app/api/admin/iriss-pavadzimes/[id]/route.ts:24` POST | `IrissWaybillStopConfirm` | `requireIrissSectionApi("pavadzimes")` | Rinda + rinda CSDD | Change history ~103 | P3 |
| Waybill pieprasījums - atcelt | `app/api/admin/iriss/waybill-requests/[id]/route.ts:189` | Dialogs Aivara čatā | `requireIrissSectionApi("pavadzimes")` | Soft `cancelled` | `appendStaffAudit` `waybill_cancelled` | P3 |
| Loģistikas pasūtījums - arhivēt | `app/api/admin/iriss-logistics/orders/[id]/route.ts:50` PATCH | `IrissLogistikaCabinet.tsx` ~179 | `requireIrissLogisticsApi()` + write gate | Soft archive | Nav | P2 |
| Loģistikas pasūtījums - dzēst (manual) | `app/api/admin/iriss-logistics/orders/[id]/route.ts:89` | Confirm cargo/plan UI | Logistics API + write gate | Hard (tikai `source=manual`) | Nav | P2 |
| Autoparks auto - dzēst | `app/api/admin/iriss-logistics/autoparks/[id]/route.ts:107` | `AutoparksV2Cabinet.tsx` ~360 `DELETE_CAR_CONFIRM_LV` | Logistics + write gate | Hard (piezīmes/darbi; faili var palikt) | Daļēji event log | P2 |
| Autoparks fails - dzēst | `app/api/admin/iriss-logistics/autoparks/files/[fileId]/route.ts:79` | UI confirm | Logistics + write gate + `sumFileForbidden` | **Soft** | Autoparks events | P3 |
| Kabineta dokuments - dzēst | `app/api/admin/iriss-logistics/documents/[id]/route.ts:42` | Kabinets UI | Logistics + access rules | **Soft** | `appendCabinetAudit` delete | P3 |
| Šofera saites - atsaukt visas | `app/api/admin/iriss-logistics/driver-link/route.ts:27` | `IrissLogistikaCargoPlan.tsx` ~1207 confirm | Logistics + write gate | Hard | `resource_deleted` | P3 |
| Maršruta šablons - dzēst | `app/api/admin/iriss-logistics/route-templates/[id]/route.ts:53` | Panel confirm ~1296 | Logistics + write gate | Hard | `resource_deleted` | P3 |
| Izsoļu avots - dzēst | `app/api/admin/iriss-logistics/auction-sources/[id]/route.ts:45` | Panel | `requireIrissLogisticsApi()` + write gate | Hard | `resource_deleted` | P3 |
| Kabineta piekļuve - dzēst noteikumu | `app/api/admin/iriss-logistics/cabinet-access/route.ts:31` | Admin panel | **`getAdminSession()`** (ne staff loģistika) | Hard rule | `appendCabinetAudit` | P2 |
| Autoparks v2 iegādes fails | `app/api/admin/iriss-autoparks-v2/iegade/.../faili/[fileId]/route.ts:88` | Modālis ar Dropbox brīdinājumu | `requireAutoparksV2Api("iegade")` | Soft (+ Dropbox) | Cabinet pattern | P3 |
| Autoparks v2 pamatdati bulk import | `app/api/admin/iriss-autoparks-v2/pamatdati/bulk-import/route.ts:44` | Import UI | `requireAutoparksV2Api("pamatdati")` | Pārraksta līdz 2000 rindām | V2 store history | P2 |
| Galvenā foto atiestatīšana (viens/visi) | `app/api/admin/iriss-autoparks-v2/main-foto-atiestatit/route.ts:17` | Admin-only trigger | `requireAutoparksV2Api("vesture")` | Pārraksta izvēli; backup Blob | Nav route | P2 |
| Personāls - lietotājs dzēst | `app/api/admin/staff/users/[id]/route.ts:112` POST | `IrissStaffUsersClient.tsx` ~205 confirm | `getAdminSession()` | Hard + sesijas | **`appendAudit`** staff-store | P3 |
| B2B partneris - masveida VIN pasūtījumi | `app/api/partner/orders/bulk/route.ts` POST | `B2bPartnerBulkVin.tsx` kopsavilkums, **bez** otrā modāļa | `resolveActiveB2bPartner()` | Finansiāli; idempotence `bulkKey` | Wallet/debit keys | P2 |
| B2B maciņš - bulk pirkums | `app/api/partner/wallet/bulk/route.ts` POST | Tas pats UI | Active partner | Debits | Txn idempotence | P2 |
| Partnera sesija - iziet | `app/api/partner/session/route.ts:10` | Nav (logout) | **Nav** (tikai cookie) | N/A | Nav | P3 |
| B2B demo pasūtījums / tenant | `app/api/b2b-demo/orders/[id]/route.ts:50`, `admin/b2b-demo/tenants/...:12` | Demo UI | Demo actor / platform admin | Hard | Nav | P3 |
| Bloga ieraksts + komentāri | `app/api/admin/blog-posts/route.ts:93` | Editor confirm | `getAdminSession()` | Hard + `clearBlogComments` | Nav | P3 |
| Reklāmu izdevums - dzēst rindu | `app/api/admin/ad-spend/route.ts:40` | Admin UI | `getAdminSession()` | Hard | Nav | P2 |
| Apmācību zināšana - dzēst | `app/api/admin/audit-knowledge/route.ts:163` POST | Admin | `getAdminSession()` | Soft review | Review meta | P3 |
| Stripe atmaksa / kredītu atjaunošana | `app/api/admin/dealer-data/refund/route.ts` POST | `AdminDealerRefundDialog` | `getAdminSession()` | Finansiāli | Job store | P2 |

### Kopīgs šablons: PRO pasūtījuma foto DELETE

Šie maršruti lieto līdzīgu POST/DELETE ķermeni (`photoIds`, `deleteAll`) un `getAdminSession()`:

`listing-analysis-photo`, `listing-peek-photo`, `cc-vin-photo`, `consultation-slot-photo`, `incident-photo`, `asv-photo`, `auto-records-photo` (katra ~72-151 rinda DELETE).

| | | UI: confirm / delete all | Server: admin session | Hard Blob | `recordProOrderPhotoDeletion` | P3 |

## Masveida darbības (papildu)

| Darbība | Limits / idempotence | Daļēja kļūda |
|---------|----------------------|--------------|
| B2B bulk VIN | `BULK_VIN_MAX` = 20 (`lib/b2b-partner-bulk-vin.ts:8`); `bulkKey` atkārtojums = replay (`lib/b2b-partner-bulk-vin-debit.ts`) | Kredītu trūkums: viss batch noraidīts |
| B2B wallet bulk | Item-level keys `bulkKey:vin` | Atsevišķi row failure UI |
| Autoparks import | 2000 rindas; `overwrite` flags | Import atskaites store |
| Copilot apply | Destructive vienmēr `skipped` bez `allowDestructive` | Citi actioni var izdoties |
| Listings reset | Tukšs `vehicles[]`; momentuzņēmumi paliek | 500, ja save fail |

## Bāreņi un atsaucamība (ievērojami)

- **Autoparks v1 auto DELETE:** automa, istaba, notikumi - hard; faili glabātuvē var palikt (`iriss-logistics/autoparks/[id]` komentārs).
- **Pavadzīme DELETE:** Dropbox/CSDD netiek dzēsts; derīgu pavadzīmi nevar (409).
- **PD DELETE:** token/lēmuma faili noņemti ar `deleteIrissPd`.
- **Partner DELETE:** pasūtījumu vēsture projektā nav kaskādes šajā route (jāpārbauda atsevišķi atkarībā no partner id atsaucēm).
- **Sludinājumu reset:** neaiztiek pasūtījumus, favorītus, paslēptos.

## Produkta izvēles (ārpus koda)

1. Vai B2B masveida pasūtījumam vajag otru apstiprinājuma modāli (tagad tikai kopsavilkums)?
2. Vai B2B partnera dzēšanai vietā vienmēr piedāvāt tikai `disabled` + datu arhīvu?

## Saistītie testi

- `lib/destructive-actions-audit.test.ts` (`DESTRUCTIVE_KNOWN_DEBT_COUNT` = 2)
- `lib/admin-destructive-audit.test.ts`
- `lib/iriss-logistics-auction-sources-write-gate.test.ts` (403 bez rakstīšanas)