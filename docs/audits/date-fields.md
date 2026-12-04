# Datuma/laika lauku audits (1. solis)

Datums: 2026-12-04. Tikai inventarizācija un riski - **koda labojumi šajā solī nav**.

Apjoms: PRO admin, IRISS admin (pasūtījumi, Autoparks, pavadzīmes UI, Loģistika, Grāmatvedis/PKD, Serviss), B2B, publiskā daļa, B2B demo. CSDD pavadzīmju **izsūtīšanas** loģika skatīta tikai lasīšanā.

Vienotais mērķis attēlošanā: `DD.MM.GGGG`, laiks `24h` (`HH:MM`). Glabāšanā kalendāra datumam: `YYYY-MM-DD` (vai ISO ar laiku UTC, kad ir precīzs termiņš). Laika josla: `Europe/Riga` (ar DST).

## Kopsavilkums

| Veids | Skaits |
|-------|--------|
| `type=date` / `datetime-local` / `type=time` UI | ~25 ievades (skat. tabulu) |
| Brīva teksta datumu lauki (PRO avoti, dīleris, u.c.) | ~40+ rindas |
| Reference implementācija ar Rīgas TZ | `IrissOfferDeadlineField` + `lib/iriss-offer-valid-until.ts` |
| Zināmais parāds (`DATE_FIELDS_KNOWN_DEBT_COUNT`) | 18 |

## Atradumi

| ID | Fails:rinda | Lauks / vieta | Problēma | Risks | Statuss |
|----|-------------|---------------|----------|-------|---------|
| DAT-001 | `components/admin/AdminOrdersTable.tsx:294-365` | Manuālā pasūtījuma `created` (`datetime-local`) | `unixToDatetimeLocalValue` un saglabāšana izmanto **pārlūka lokālo** TZ; skats `Intl` ar `Europe/Riga` | Operators ārpus LV vai ap DST robežām redz vienu laiku, ievada otru; Unix brīdis var būt par stundu/dienu nepareizs | lēmums Claude/Nils |
| DAT-002 | `lib/iriss-pasutijumi-types.ts:621-633` | `orderDate` (jauns pasūtījums) | Noklusējums `nowIso.slice(0, 10)` = **UTC** kalendārā diena | Pēc ~22:00-23:00 UTC pasūtījuma datums var būt par dienu agrāks nekā Rīgā | lēmums Claude/Nils |
| DAT-003 | `lib/b2b-demo-orders.ts:176` / `components/b2b-demo/B2bDemoOrdersClient.tsx:171` | `orderDate` | Tas pats UTC `slice(0, 10)` demo plūsmā | Demo neatspoguļo LV kalendāru | lēmums Nils |
| DAT-004 | `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:419,821` | `createdAt` attēlojums | `createdAt.slice(0, 10)` bez `Europe/Riga` | Virsraksts «Nopirkts DD.MM.GGGG» var būt par dienu nepareizs | lēmums Claude/Nils |
| DAT-005 | `components/admin/AdminCsddSourceBlock.tsx:116-122,558-614` | `firstRegistration`, `firstRegistrationLatvia`, `nextInspectionDate`, `prevInspectionDate`, `insuranceValidUntil` | `type=date` vienmēr saistīts ar `strVal`; vecie `DD.MM.GGGG` ieraksti netiek automātiski pārveidoti (OCTA ir izņēmums `isNonDateOctaValue`) | Tukšs datepicker, datums «pazūd» atverot; iOS/Safari rāda tukšu vērtību | lēmums Claude/Nils |
| DAT-006 | `components/admin/AdminCsddSourceBlock.tsx:698-709` | Nobraukuma tabulas `date` | Brīvs teksts, formāts nav validēts | `31.02.`, jaukti `DD.MM` / `MM.YYYY` PDF un AI | lēmums Claude |
| DAT-007 | `components/admin/AdminDealerVisitsTable.tsx:333,563` | Dīlera vizītes `date` | Teksts + `inputMode=numeric`, placeholders `01.12.2023` | Nav ISO; grūti salīdzināt ar CSDD/OEM | lēmums Claude/Nils |
| DAT-008 | `components/admin/IrissOfferDeadlineField.tsx:49-67` | `validUntil` + laiks → `validUntilAt` | Implementācija ar `parseOfferDeadlineInput` / `rigaLocalToUtcIso` | Reference - regression jāsargā | droši |
| DAT-009 | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:797-806` | `validUntil` | Tikai `type=date`, bez laika un `validUntilAt` | Atšķiras no pasūtījumu istabas (`IrissOfferDeadlineField`); termiņš dienas precizitātē | lēmums Nils |
| DAT-010 | Vairāki `type=date` (CSDD, Autoparks `firstRegDate`, `purchaseDate`, u.c.) | Kalendāra datumi | Nav `min`/`max` (piem. pirmā reģistrācija nākotnē, rēķina datums pirms 1990) | Loģiski nepareizi dati nonāk JSON/PDF | lēmums Nils |
| DAT-011 | Visi `type=date` / `type=time` | Native inputs | Safari/iOS rāda OS lokalizētu picker; **nav** vienota `DD.MM.GGGG` UI | Operators redz atšķirīgu formātu nekā PDF/klientam; QA jābūt uz īstām ierīcēm | lēmums Nils |
| DAT-012 | `components/admin/AdminKfzGutachtenPanel.tsx:189-197` | `1. reģistrācija` | `type=text`, `onChange` `.slice(0, 10)` | Pilns `DD.MM.GGGG` (10 rakstz.) tiek nocirsts; datums nepienāk līdz API | lēmums Claude |
| DAT-013 | `components/admin/iriss-logistika/IrissLogistikaClient.tsx:245` | Šodienas filtrs | `new Date().toISOString().slice(0, 10)` | Peļņu/plānu filtri ap UTC pusnakti novirzās no Rīgas «šodienas» | lēmums Claude |
| DAT-014 | `components/admin/PkdCommissionInvoiceTool.tsx:201-208` / `lib/pkd-commission-invoice-store.ts:61-65` | `invoiceDate` | Brīvs teksts `DD.MM.GGGG.`; defaults no `Date.getDate()` (servera lokālā TZ) | Neatbilst `YYYY-MM-DD` API citur; PVN/rēķinu vienotība | lēmums Nils |
| DAT-015 | `components/admin/AdminBlogPostEditor.tsx:172-178` / `lib/blog/post-store.ts:115-118` | `publishedAt` | Teksta lauks «YYYY-MM-DD» bez `type=date`; store aizstāj ar UTC šodienu | Nederīgs ievads klusi kļūst par «šodien» | lēmums Claude |
| DAT-016 | `lib/iriss-pasutijumi-store.ts:540,644` / `lib/iriss-logistics-store.ts:317` | `orderDate`, `pickupDate`, `freeParkingUntil` | Tikai string clips; nav obligāta `YYYY-MM-DD` pārbaude | Sabojāts JSON no cita klienta var salauzt date inputus | lēmums Claude |
| DAT-017 | `components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx:44-88` | Izdevumu `date` | Jaunam izdevumam nav datuma ievades; esošajiem tikai `fmtDateLv` | Datums tikai no servera/heuristikas; operators nevar labot | lēmums Nils |
| DAT-018 | `components/admin/AdminTirgusSourceBlock.tsx:305,384` u.c. | Avotu datumi | Teksts, placeholders `DD.MM.GGGG` (Tirgus, Vendor, VinRegistry, LTAB, Carfax, CcVin) | Formātu jaukums starp avotiem; nav `cleanDateStr` visur | lēmums Claude/Nils |
| DAT-019 | `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:472-505` | `pickupDate`, `freeParkingUntil` | `onChange` uzreiz PATCH; `pickupDate` state dažreiz bez `setPickupDate` pirms salīdzināšanas (472-481) | Ātra ievade / atcelšana var atstāt UI un serveri nesinhronizētus | lēmums Claude |
| DAT-020 | `components/b2b/B2bPartnerArchive.tsx:186-200` | Arhīva filtri `dateFrom`, `dateTo` | `type=date`, vērtības `YYYY-MM-DD` | Filtrs konsekvents ar native input | droši |
| DAT-021 | `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/route.ts:74-79` / `iegade/[id]/route.ts:39-40` | `arrivedAt`, `firstRegDate`, `purchaseDate` | Servera `invalid_date` regex | Aizsargā pret ne-ISO | droši |
| DAT-022 | `lib/date-ymd-lv.ts`, `lib/iriss-logistics-types.ts:390-394` | Attēlošana | `formatYmdLv`, `formatLogisticsDate` → `DD.MM.GGGG` | PDF/saraksti konsekventi, ja avots ir ISO | droši |
| DAT-023 | `lib/iriss-advance.ts:39-48,83` | `paidAt` | `rigaTodayYmd`, `isYmd` normalizācija | Avanss date input saņem pareizu LV «šodienu» | droši |

## Inventarizācija: native date/time UI

| Fails:rinda | Lauks | Glabāšana / piezīmes |
|-------------|-------|---------------------|
| `AdminOrdersTable.tsx:361` | Manuālais pasūtījums laiks | Unix s; skat. DAT-001 |
| `AdminCsddSourceBlock.tsx:560,608` | CSDD kalendāra lauki | String laukos; skat. DAT-005 |
| `AdminDealerCheckHistory.tsx:52,61` | Filtrs no/līdz | `YYYY-MM-DD` filtram |
| `AdminBusinessPogaCard.tsx:68,72` | `bpFrom`, `bpTo` | GET forma, `defaultValue` |
| `AdminAdsAttributionCard.tsx:378,388` | Izdevumu periods | `YYYY-MM-DD` |
| `IrissOrderClientDataCard.tsx:99` | `orderDate` | `YYYY-MM-DD` |
| `IrissOrderRoom.tsx:821` | `orderDate` | `YYYY-MM-DD` |
| `IrissAdvanceSection.tsx:70` | `paidAt` | `YYYY-MM-DD`; skat. DAT-023 |
| `IrissOfferDeadlineField.tsx:51,60` | Termiņš datums+laiks | `validUntilAt` ISO UTC |
| `PiedavajumsDetail.tsx:799` | `validUntil` | Tikai datums; skat. DAT-009 |
| `IrissLogistikaCabinet.tsx:473,497` | `pickupDate`, `freeParkingUntil` | `YYYY-MM-DD`; skat. DAT-019 |
| `AutoparksV2Pamatdati.tsx:200,206` | `arrivedAt`, `firstRegDate` | ISO; servera validācija DAT-021 |
| `AutoparksV2Iegade.tsx:337-342` | `purchaseDate` | ISO |
| `B2bPartnerArchive.tsx:186,197` | Arhīva periodi | DAT-020 |
| `B2bDemoOrdersClient.tsx:308,501` | `orderDate`, `validUntil` | Demo; skat. DAT-003 |

## Inventarizācija: bez kalendāra (pavadzīmes, serviss)

| Vieta | Datums |
|-------|--------|
| `IrissWaybillMobileForm.tsx` | Derīgums stundās; attēlo `formatRigaDateTimeComma` (lasīts, netika mainīts) |
| `AutoparksV2Serviss.tsx:416-417` | Rēķina datums tikai lasāms (`fmtDateLv`) |
| Publiskā checkout / home | Nav `type=date` lauku (2026-12-04 grep) |

## Nākamie soļi (ārpus šī PR)

1. Vienots `lib/date-riga.ts` (ymd today, iso↔lv, datetime-local Rīgā) un pakāpeniska migrācija.
2. CSDD datumus pirms `type=date` normalizēt uz `YYYY-MM-DD` (vai teksta lauks ar masku).
3. PRO avotu datumu lauku politika: teksts `DD.MM.GGGG` + `cleanDateStr` vs native input.
4. Regression testi no `lib/date-fields-audit.test.ts` (šobrīd `it.todo`).

## Ko šajā solī neaiztika

- CSDD pavadzīmju izsūtīšanas kods
- PDF ģenerācija un izkārtojums
- UI izskats
- package-lock / jaunas atkarības