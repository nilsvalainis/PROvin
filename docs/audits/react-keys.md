# React sarakstu atslēgu un rediģējamo sarakstu audits (1. solis)

Datums: 2025-12-04. Mērķis: fiksēt zināmo parādu pirms labojumiem produkta kodā. Nav mainīts vizuālais izskats, PDF ceļš vai runtime uzvedība.

## Statuss (2. solis, 2025-12-04)

| KEY | Statuss | Piezīme |
| --- | --- | --- |
| KEY-001..009 | **Labots** | `useAdminStableRowKeys` / `beforeRemove` (tikai UI ref, dati/PDF formāts nemainīts) |
| KEY-010..020 | **Labots** | `key={id}`, indekss vai `vin+date` kombinācijas |
| Parāda skaits | **0** | `REACT_KEYS_KNOWN_DEBT_COUNT` |

## Metodika

Meklēts repozitorijā (`*.tsx`, `*.jsx`):

- `key={i}` / `key={index}` / `key={ri}` tabulās un sarakstos ar `dropOrResetRow`, rindas dzēšanu vai pārkārtošanu
- Nestabilas atslēgas renderī (`Math.random`, `Date.now`, `crypto.randomUUID` tieši `key={...}` izteiksmē; šeit gandrīz nav)
- Dublētas atslēgas (VIN, virsraksts, checklist teksts)
- `defaultValue` rediģējamās rindās, kur React pēc dzēšanas var „pārlikt” DOM vērtību
- Lokālais `useState` rindas apakškomponentē
- `Fragment` ar `key={indekss}` vairākrindu negadījumu tabulās

**Ieteicamais paraugs jau repozitorijā:** `lib/iriss-stable-row-keys.ts` (`nextStableRowKeys`) - lietots `components/admin/IrissScanLinksDrawer.tsx`. Eļļas intervālu grafiks: `row.id` (`AdminOilChangeIntervalEditor.tsx`). IRISS piedāvājuma/PRO sludinājuma bildes: stabilais `att.id` / `photo.id`.

## Labas prakses (nav parāda)

| Vieta | Piezīme |
| --- | --- |
| `IrissScanLinksDrawer.tsx` | `nextStableRowKeys` dzēšot saites |
| `AdminOilChangeIntervalEditor.tsx` | `key={row.id}`, kārtošana augšup/lejup |
| `AdminCitiAvotiSourceBlock.tsx` | `keysRef` sadaļām ar „Noņemt avotu” |
| `PdPhotoSorter.tsx`, `IrissOfferImageSorter.tsx`, `AdminListingAnalysisPhotos.tsx` | `key={id}` DnD bildēm |
| `DzintarzemeTameSection.tsx` | `key={row.id}` papildu pakalpojumiem |
| `AdminCostsView.tsx` | `key={row.id}` izmaksu rindām |

## Atradumi (parāds)

### KEY-001 - VIN reģistrs, nobraukuma tabula

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminVinRegistrySourceBlock.tsx:532` |
| Scenārijs | Operators dzēš 2. nobraukuma rindu; 3. rindas datums/odometrs/valsts parādās 2. rindā, bet stāvoklis paliek piesaistīts vecajam indeksam |
| Risks | Augsts - kļūdaini avota dati PDF un klienta komentāros |
| Ieteikums | Stabila rindas `id` blokā vai `nextStableRowKeys` refā; `key={row.id}` |
| UX | lēmums Claude/Nils |

### KEY-002 - VIN reģistrs, laika līnija

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminVinRegistrySourceBlock.tsx:648` |
| Scenārijs | Dzēšot vidējo notikumu, pēdējās rindas teksts „pārlēk” uz dzēsto slotu |
| Risks | Augsts |
| Ieteikums | Kā KEY-001 |
| UX | lēmums Claude/Nils |

### KEY-003 - VIN reģistrs, negadījumi

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminVinRegistrySourceBlock.tsx:755` |
| Scenārijs | Dzēšot CSNg rindu, summa/datums no nākamās rindas paliek nepareizā `<tr>` |
| Risks | Augsts |
| Ieteikums | Kā KEY-001 |
| UX | lēmums Claude/Nils |

### KEY-004 - CC VIN avota tabulas (vairākas)

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminCcVinSourceBlock.tsx:392,505,687,812,900,998,1103,1170` |
| Scenārijs | Dzēšot servisa vai specifikācijas rindu, kontrolētie `value={...}` lauki vizuāli „pārkārtojas” starp rindām |
| Risks | Augsts |
| Ieteikums | Vienots rindas `id` visos `CcVin*Row` tipiem; migrēt esošos datus ar ģenerētu id saglabāšanā |
| UX | lēmums Claude/Nils |

### KEY-005 - ASV (AutoDNA u.c.) tabulas

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminAsvSourceBlock.tsx:333,387,442,512,564,617` |
| Scenārijs | Tas pats kā KEY-001 pie `dropOrResetRow` |
| Risks | Augsts |
| Ieteikums | Kā KEY-004 |
| UX | lēmums Claude/Nils |

### KEY-006 - CSDD oficiālais, nobraukums

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminCsddSourceBlock.tsx:684` |
| Scenārijs | Dzēšot CSDD nobraukuma ierakstu, lauki saplūst ar nepareizu rindu |
| Risks | Augsts |
| Ieteikums | Stabila atslēga + esošais `dropOrResetRow` |
| UX | lēmums Claude/Nils |

### KEY-007 - CARFAX tabulas

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminCarfaxSourceBlock.tsx:542,662` |
| Scenārijs | Dzēšot nobraukuma vai bojājumu rindu, dubultā bloka `DamageRows` ar `key={i}` pārceļ focus un ievadi |
| Risks | Augsts |
| Ieteikums | Rindas id; negadījumiem `Fragment key={ri}` aizvietot ar stabilu id abām `<tr>` |
| UX | lēmums Claude/Nils |

### KEY-008 - Vendor / CarVertical tabulas

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminVendorAvotuSourceBlock.tsx:289` (nobraukums), `:571` (`<Fragment key={ri}>` negadījumi) |
| Scenārijs | Dzēšot negadījumu, apakšrinda ar bojājumu detaļām paliek pie nepareizā ieraksta |
| Risks | Augsts |
| Ieteikums | Kā KEY-007 |
| UX | lēmums Claude/Nils |

### KEY-009 - LTAB avots

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminLtabSourceBlock.tsx:210,444` |
| Scenārijs | Dzēšot LTAB rindu vai izziņas claim, summas lauki „pārlēk” |
| Risks | Augsts |
| Ieteikums | Stabila atslēga claims masīvam |
| UX | lēmums Claude/Nils |

### KEY-010 - Autoparks, citi izdevumi

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx:45-66` |
| Scenārijs | `key={r.id}` ir pareizi, bet `defaultValue` uz `input`: dzēšot 2. izdevumu, 3. rindas teksts/summa atpaliek DOMā līdz pilnai pārlādei |
| Risks | Vidējs |
| Ieteikums | Kontrolēts `value` + `onBlur` saglabāšana vai `key={r.id}` uz katra `input` |
| UX | lēmums Claude/Nils |

### KEY-011 - PRO sludinājuma foto grupas virsraksts

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminListingAnalysisPhotos.tsx:936-939` |
| Scenārijs | `defaultValue={group.title}` un `key={\`${group.id}:${group.title}\`}`: pēc virsraksta labošanas pārrender remount; dzēšot grupu ar līdzīgu nosaukumu, iespējama īslaicīga „cita grupas” virsraksta parādīšanās |
| Risks | Vidējs |
| Ieteikums | Kontrolēts virsraksts vai tikai `key={group.id}` uz ievades lauka |
| UX | lēmums Claude/Nils |

### KEY-012 - IRISS piedāvājums, checklist

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:602` |
| Scenārijs | Divi checklist punkti ar vienādu tekstu (šablons + manuāls): `key={it.text}` duplicē atslēgas; noņemot vienu, React brīdinājums un nepareizs checkbox |
| Risks | Vidējs |
| Ieteikums | Stabils `id` katram `IrissPdCheckItem` (ģenerēt pie pievienošanas) |
| UX | lēmums Claude/Nils |

### KEY-013 - IRISS piedāvājums, Auto1 īsais kopsavilkums

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:949,957` |
| Scenārijs | Divi Auto1 lauki ar vienādu `label` (bieži „Bojājums” u.c.): React key collision, kļūdaina kolonna |
| Risks | Zems-vidējs (galvenokārt lasāms) |
| Ieteikums | `key={\`${r.label}-${i}\`}` vai avota kods |
| UX | lēmums Claude/Nils |

### KEY-014 - B2B bulk VIN kļūdu saraksts

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/b2b/B2bPartnerBulkVin.tsx:456` |
| Scenārijs | Vienā batch vairāki vienādi VIN kļūdaini: `key={row.vin}` dublējas, saraksts renderējas nekorekti |
| Risks | Vidējs |
| Ieteikums | `key={row.vin + "-" + i}` vai atsevišķs kļūdas id |
| UX | lēmums Claude/Nils |

### KEY-015 - VIN SCAN pēdējie skenējumi

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminVinScanRecent.tsx:42` |
| Scenārijs | Vēsturē divi ieraksti ar `ZZ999ZZ9999999999`: otrais pazūd no saraksta vai klikšķis nes pareizo |
| Risks | Zems-vidējs |
| Ieteikums | `key={\`${e.vin}-${e.at}\`}` (kā `AdminVinScanPanel` history) |
| UX | lēmums Claude/Nils |

### KEY-016 - Izsoļu arhīvs, jaunākie VIN

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminAuctionArchiveView.tsx:164,188` |
| Scenārijs | Tas pats VIN vēsturē divreiz: viena rinda nepiesaistās pareizi |
| Risks | Zems |
| Ieteikums | Unikāla atslēga `vin + date` vai rindas id |
| UX | lēmums Claude/Nils |

### KEY-017 - Autoparks serviss, `AmountRow` lokālais stāvoklis

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx:446-455` |
| Scenārijs | `InvoiceRow` izmanto `key={i.id}`, bet `AmountRow` iekšā `useState(edit)`: pārslēdzoties starp rēķiniem bez unmount, redaktors var palikt atvērts nepareizam rēķinam |
| Risks | Zems-vidējs |
| Ieteikums | `key={inv.id}` uz `AmountRow` vai pacelt `edit` uz vecāku ar `inv.id` |
| UX | lēmums Claude/Nils |

### KEY-018 - Servisa lapa drukā, tehniskie lauki

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/iriss-autoparks-v2/ServisaLapaSheets.tsx:44` |
| Scenārijs | Divi `tech` ieraksti ar vienādu `label`: React brīdinājums drukas priekšskatā |
| Risks | Zems |
| Ieteikums | `key={\`${t.label}-${i}\`}` |
| UX | lēmums Claude/Nils |

### KEY-019 - CARFAX tehniskie KvRow

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminCarfaxSourceBlock.tsx:296` |
| Scenārijs | Rediģējami lauki ar vienādu `t.label` (reti): focus un PDF toggles pārklājas |
| Risks | Zems-vidējs |
| Ieteikums | Unikāls `pdfKey` vai indekss atslēgā |
| UX | lēmums Claude/Nils |

### KEY-020 - Outvin aprīkojuma tabula

| Lauks | Vērtība |
| --- | --- |
| Fails:rinda | `components/admin/AdminOutvinDealerReportFields.tsx:180` |
| Scenārijs | Filtrējot/izcelot aprīkojumu, `key={i}` pie fiksēta indeksa saraksta: pēc avota atjaunošanas izcelums var piesaistīties nepareizai rindai |
| Risks | Vidējs (dīlera aprīkojuma izcēlums PDF) |
| Ieteikums | Stabils id no `line.code` + `line.description` |
| UX | lēmums Claude/Nils |

## Zema prioritāte (statiski / tikai lasāms)

Šiem `key={i}` ir pieņemami vai risks tikai teorētisks; labot kopā ar lielāku refaktoru, ne steidzami:

- `components/admin/AdminCsddBlokiPanel.tsx:318` (CSDD bremžu tabula, tikai lasāms)
- `components/admin/AdminOutvinStructuredSections.tsx:159,281` (strukturēts imports, bez dzēšanas)
- `components/admin/OrderDetailWorkspace.tsx:869,896,943` (`PreviewSegmentView`, statisks priekšskats)
- Publiskās lapas: `HomeCaseTimeline.tsx`, `IrissOfferPublicView.tsx`, `PdAuto1Blocks.tsx:173` u.c. (fiksēts saturs, bez rediģēšanas)
- `components/admin/iriss-autoparks-v2/AutoparksV2ServisaLapa.tsx:87` (PDF lapu skaits pēc ielādes nemainās ar lietotāja darbību)

## Loģistika / šabloni

`IrissLogistikaCargoPlan.tsx:1318` - `defaultValue` šablona adreses labošanā ir pieņemams, jo `TemplateEditor` montējas uz `key={tpl.id}` (`:1424`). Risks zems.

## Nākamais solis (3. fāze, vēlāk)

1. Opcija: pastāvīgs `id` serializētajos rindas objektos (tikai ja Nils apstiprina shēmas maiņu).
2. E2E / `renderHtml` dzēšanas scenāriji kritiskākajiem admin blokiem.