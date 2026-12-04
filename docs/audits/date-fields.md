# Datuma/laika lauku audits

Datums: 2026-12-04. **1. solis:** inventarizācija. **2. solis (PR #1763):** droši labojumi ar `lib/date-riga.ts` (bez datu migrācijas, bez CSDD pavadzīmju izsūtīšanas, DAT-009/DAT-018/iOS bez izmaiņām).

Apjoms: PRO admin, IRISS admin (pasūtījumi, Autoparks, pavadzīmes UI, Loģistika, Grāmatvedis/PKD, Serviss), B2B, publiskā daļa, B2B demo. CSDD pavadzīmju **izsūtīšanas** loģika skatīta tikai lasīšanā.

Vienotais mērķis attēlošanā: `DD.MM.GGGG`, laiks `24h` (`HH:MM`). Glabāšanā kalendāra datumam: `YYYY-MM-DD` (vai ISO ar laiku UTC, kad ir precīzs termiņš). Laika josla: `Europe/Riga` (ar DST).

## Kopsavilkums

| Veids | Skaits |
|-------|--------|
| `type=date` / `datetime-local` / `type=time` UI | ~25 ievades (skat. tabulu) |
| Brīva teksta datumu lauki (PRO avoti, dīleris, u.c.) | ~40+ rindas |
| Reference implementācija ar Rīgas TZ | `IrissOfferDeadlineField` + `lib/iriss-offer-valid-until.ts` |
| Kopīgs helpers (2. solis) | `lib/date-riga.ts` |
| Zināmais parāds (`DATE_FIELDS_KNOWN_DEBT_COUNT`) | 12 |

## Atradumi

| ID | Fails:rinda | Lauks / vieta | Problēma | Risks | Statuss |
|----|-------------|---------------|----------|-------|---------|
| DAT-001 | `components/admin/AdminOrdersTable.tsx` | Manuālā pasūtījuma `created` (`datetime-local`) | Bija pārlūka lokālā TZ | Operators ārpus LV / DST | **labots** (`unixSecToRigaDatetimeLocalValue` / `rigaDatetimeLocalValueToUnixSec`) |
| DAT-002 | `lib/iriss-pasutijumi-types.ts` | `orderDate` (jauns pasūtījums) | Bija UTC `slice(0, 10)` | Nepareiza diena pēc vakara | **labots** (`rigaYmdFromInstant`) |
| DAT-003 | `lib/b2b-demo-orders.ts` / `B2bDemoOrdersClient.tsx` | `orderDate` | UTC `slice(0, 10)` | Demo neatspoguļo LV kalendāru | **labots** |
| DAT-004 | `IrissLogistikaCabinet.tsx` | `createdAt` attēlojums | Bija `slice(0, 10)` | Virsraksts par dienu nepareizs | **labots** (`rigaYmdFromInstant`) |
| DAT-005 | `AdminCsddSourceBlock.tsx` | CSDD kalendāra lauki | `type=date` ar veco `DD.MM.GGGG` | Tukšs picker | **labots** (normalizācija tikai `value`, glabāšana nemainīta) |
| DAT-006 | `AdminCsddSourceBlock.tsx:698-709` | Nobraukuma tabulas `date` | Brīvs teksts, formāts nav validēts | `31.02.`, jaukti formāti | lēmums Claude |
| DAT-007 | `AdminDealerVisitsTable.tsx` | Dīlera vizītes `date` | Teksts, nav ISO | Grūti salīdzināt | lēmums Claude/Nils |
| DAT-008 | `IrissOfferDeadlineField.tsx` | `validUntil` + laiks | `parseOfferDeadlineInput` / `rigaLocalToUtcIso` | Reference | droši |
| DAT-009 | `PiedavajumsDetail.tsx` | `validUntil` | Tikai `type=date` | Atšķiras no pasūtījumu istabas | lēmums Nils |
| DAT-010 | Vairāki `type=date` | Kalendāra datumi | Nav `min`/`max` | Loģiski nepareizi dati | lēmums Nils |
| DAT-011 | Visi `type=date` / `type=time` | Native inputs | iOS/Safari OS formāts | QA uz ierīcēm | lēmums Nils |
| DAT-012 | `AdminKfzGutachtenPanel.tsx` | `1. reģistrācija` | `slice(0, 10)` nocērt datumu | Nepilns datums | lēmums Claude |
| DAT-013 | `IrissLogistikaClient.tsx` | Šodienas filtrs | Bija UTC `slice(0, 10)` | Filtri ap pusnakti | **labots** (`rigaTodayYmd`) |
| DAT-014 | `PkdCommissionInvoiceTool.tsx` / `pkd-commission-invoice-store.ts` | `invoiceDate` | Brīvs teksts; servera TZ | PVN vienotība | lēmums Nils |
| DAT-015 | `AdminBlogPostEditor.tsx` / `blog/post-store.ts` | `publishedAt` | Teksts bez validācijas; store UTC šodien | Nederīgs ievads | daļēji (`post-store` defaults Rīgā); redaktors lēmums Claude |
| DAT-016 | `iriss-pasutijumi-store.ts` / `iriss-logistics-store.ts` | `orderDate`, u.c. | Nav obligātas pārbaudes | Sabojāts JSON | lēmums Claude |
| DAT-017 | `AutoparksV2Izdevumi.tsx` | Izdevumu `date` | Nav ievades jaunam | Operators nevar labot | lēmums Nils |
| DAT-018 | `AdminTirgusSourceBlock.tsx` u.c. | Avotu datumi | Teksts `DD.MM.GGGG` | Formātu jaukums | lēmums Claude/Nils |
| DAT-019 | `IrissLogistikaCabinet.tsx` | `pickupDate`, `freeParkingUntil` | Tūlītējs PATCH / state | UI vs serveris | lēmums Claude |
| DAT-020 | `B2bPartnerArchive.tsx` | Arhīva filtri | `type=date` `YYYY-MM-DD` | Konsekvents | droši |
| DAT-021 | Autoparks v2 API | `arrivedAt`, u.c. | Servera `invalid_date` | Aizsargā pret ne-ISO | droši |
| DAT-022 | `date-ymd-lv.ts`, `iriss-logistics-types.ts` | Attēlošana | `formatYmdLv`, `formatLogisticsDate` | PDF/saraksti | **labots** (normalizācija lasīšanā) |
| DAT-023 | `iriss-advance.ts` | `paidAt` | `rigaTodayYmd` | LV «šodiena» | droši (`date-riga`) |

## Inventarizācija: native date/time UI

| Fails:rinda | Lauks | Glabāšana / piezīmes |
|-------------|-------|---------------------|
| `AdminOrdersTable.tsx` | Manuālais pasūtījums laiks | Unix s; DAT-001 labots |
| `AdminCsddSourceBlock.tsx` | CSDD kalendāra lauki | String; DAT-005 labots (value) |
| `AdminDealerCheckHistory.tsx:52,61` | Filtrs no/līdz | `YYYY-MM-DD` filtram |
| `AdminBusinessPogaCard.tsx:68,72` | `bpFrom`, `bpTo` | GET forma, `defaultValue` |
| `AdminAdsAttributionCard.tsx:378,388` | Izdevumu periods | `YYYY-MM-DD` |
| `IrissOrderClientDataCard.tsx:99` | `orderDate` | `YYYY-MM-DD` |
| `IrissOrderRoom.tsx:821` | `orderDate` | `YYYY-MM-DD` |
| `IrissAdvanceSection.tsx:70` | `paidAt` | `YYYY-MM-DD`; DAT-023 |
| `IrissOfferDeadlineField.tsx:51,60` | Termiņš datums+laiks | `validUntilAt` ISO UTC |
| `PiedavajumsDetail.tsx:799` | `validUntil` | Tikai datums; DAT-009 |
| `IrissLogistikaCabinet.tsx:473,497` | `pickupDate`, `freeParkingUntil` | `YYYY-MM-DD`; DAT-019 |
| `AutoparksV2Pamatdati.tsx:200,206` | `arrivedAt`, `firstRegDate` | ISO; DAT-021 |
| `AutoparksV2Iegade.tsx:337-342` | `purchaseDate` | ISO |
| `B2bPartnerArchive.tsx:186,197` | Arhīva periodi | DAT-020 |
| `B2bDemoOrdersClient.tsx:308,501` | `orderDate`, `validUntil` | DAT-003 labots |

## Inventarizācija: bez kalendāra (pavadzīmes, serviss)

| Vieta | Datums |
|-------|--------|
| `IrissWaybillMobileForm.tsx` | Derīgums stundās; `formatRigaDateTimeComma` |
| `AutoparksV2Serviss.tsx:416-417` | Rēķina datums tikai lasāms (`fmtDateLv`) |
| Publiskā checkout / home | Nav `type=date` lauku (2026-12-04 grep) |

## Nākamie soļi (ārpus šī PR)

1. DAT-006..007, 009-012, 014-019 pēc «lēmums» rindām `lib/date-fields-audit.test.ts`.
2. CSDD nobraukuma un PRO avotu datumu politika (bez masveida migrācijas, ja vien Nils neizlemj).
3. iOS/Safari QA (DAT-011).

## Ko šajā PR neaiztika

- CSDD pavadzīmju izsūtīšanas kods
- DAT-009 PiedavajumsDetail `validUntil` laika politika
- DAT-018 avotu bloku politika
- PDF ģenerācija un izkārtojums / UI izskats
- package-lock / jaunas atkarības

## 2. solis: testi

- `lib/date-riga.test.ts`: Rīgas pusnakts, ISO/DD.MM normalizācija, 31.02., DST (pēdējā marta/oktobra svētdiena), `datetime-local` ↔ Unix s.
- `DATE_FIELDS_KNOWN_DEBT_COUNT = 12` (`lib/date-fields-audit.test.ts`).