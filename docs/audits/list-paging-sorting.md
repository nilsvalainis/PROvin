# Lapošanas, kārtošanas un lielu datu apjomu audits (PROVIN + IRISS admin)

Datums: 2025-12-04. **1. solis** - audits; **2. solis** (2025-12-04) - drošie kārtošanas / URL labojumi bez lapošanas un izskata maiņas.

**Parādu reģistrs:** `LIST_PAGING_KNOWN_DEBT_COUNT` = **21** (bija 25). Salabots: **PG-005**, **PG-009**, **PG-010**, **PG-018**. Kopīgie helperi: `lib/list-sort.ts`, `lib/iriss-pasutijumi-list-sort.ts`, `lib/admin-orders-list-url.ts`.

## Kopsavilkums

Galvenie modeļi: (1) **PRO pasūtījumi** - serverī ielādē visu Stripe/manuālo indeksu, lapošana attiecas tikai uz **izpildītajiem**; (2) **IRISS pasūtījumi / sludinājumi** - daļa ar loga porciju vai virtualizāciju; (3) **Autoparks, pavadzīmes, piedāvājumi, radars, loģistika** - tipiski **pilns saraksts** vienā ielādē un DOM bez virtualizācijas. Kārtošanā LV tekstam lielākoties ir `localeCompare(..., "lv")`; riski - nestabila secība bez sekundārā atslēgas un datumu salīdzināšana kā virkne.

## Sarakstu inventārs

| Saraksts | Maršruts | Datu avots / API | Šodienas apjoms (orient.) |
| --- | --- | --- | --- |
| PRO pasūtījumi | `/admin/dashboard` | `listAdminOrders()` | Simti līdz zemu tūkstošiem (Stripe indekss + manuālie) |
| PRO neapmaksātie | `/admin/dashboard?view=unpaid` | `listUnpaidAdminOrders()` | Atkarīgs no Stripe atvērtajām sesijām |
| Ātrie vērtējumi | `/admin/atras-vertesanas` | `listListingPeeks(200)` | Līdz 200 ierakstiem krātuvē |
| B2B partneri | `/admin/partneri` | `listB2bPartners()` | Desmitiem |
| B2B pieteikumi | `/admin/partneri/pieteikumi` | `listB2bPartnerLeads()` | Ar ierobežojumu dokumentā |
| IRISS pasūtījumi | `/admin/iriss/pasutijumi` | `listIrissPasutijumi()` | Desmitiem līdz simtiem |
| Piedāvājumi (PD) | `/admin/iriss/piedavajumi` | `listIrissPdRows()` | Desmitiem līdz simtiem |
| Autoparks v2 | `/admin/iriss/autoparks-v2` | `readAutoparksState()` + v2 | Desmitiem līdz ~500 auto |
| Pavadzīmes | `/admin/iriss/pavadzimes` | `listIrissPavadzimes()` / indekss | Simti+ |
| Radars (scan) | `/admin/iriss/scan` | `listIrissScan()` | Desmitiem |
| Sludinājumi | `/admin/iriss/sludinajumi` | `loadIrissSludinajumiPageData()` | Tūkstošiem mašīnu (aktīvā daļa lapā) |
| Loģistika | `/admin/iriss/logistika` | `listLogisticsOrders()` | Desmitiem līdz simtiem |
| Izmaksas (PRO / IRISS) | `/admin/izmaksas`, `/admin/iriss/izmaksas` | `loadCostDashboard(mēnesis)` | Aggregāts pa mēnesi, nevis rindu saraksts |
| Google sesiju žurnāls | Admin iestatījumi (API) | `GET /api/admin/google-sessions` | Sesijas cap 50, audit API atgriež 100 |
| Izmaiņu vēsture (ieraksts) | Panelī pogas | `GET /api/admin/change-history?kind=&id=` | Aug ar katru saglabāšanu |

## Biznesa izvēles (nav koda labojumu šajā solī)

| Tēma | Pašreizējais noklusējums | Piezīme |
| --- | --- | --- |
| PRO izpildīto lapas izmērs | 50 (dators), 5 izpildītie (mobilais) | **lēmums Claude/Nils** |
| PRO noklusējuma kārtošana | Jaunākie izpildītie augšā grupās; aktīvie vienmēr augšā | **lēmums Claude/Nils** |
| IRISS pasūtījumu loga izmērs | 24 rindas, infinite scroll | **lēmums Claude/Nils** |
| Autoparks noklusējuma kārtošana | `date_desc` (iegāde: jaunākie) | **lēmums Claude/Nils** |
| Ātro vērtējumu rādīšana | Līdz 80 rindām no max 200 ielādes | **lēmums Claude/Nils** |
| Sludinājumi desktop | 40 rindas / lapa + iekšēja virtualizācija | **lēmums Claude/Nils** |

## Atradumi

### PG-001 Pilns PRO pasūtījumu indekss katrā saraksta ielādē

- **Statuss:** Atvērts (lēmums Claude/Nils / servera lapošana).
- **Fails:rinda:** `app/admin/(dashboard)/dashboard/page.tsx:72-74`, `lib/admin-orders.ts:340-365`
- **Risks:** Palielināts SSR laiks, atmiņa un Blob/0 lasījumi (karodziņi, melnraksti), jo visi pasūtījumi tiek apstrādāti pirms lapošanas.
- **Ieteikums:** Servera lapošana vai atsevišķs “saraksta API” ar `cursor`/`limit`; smago aprēķinu (arkīvs, ingest) - tikai redzamajai porcijai vai fona indeksam.

### PG-002 Stripe pilna pārlasīšana ar augšējo robežu

- **Statuss:** Atvērts.
- **Fails:rinda:** `lib/admin-orders.ts:185-187`, `232-255`
- **Risks:** Refresh skenē līdz `80 × 100` complete Checkout sesijām; vecāki ieraksti var neiestāties indeksā, ja webhook/upsert nav pilnīgs.
- **Ieteikums:** Dokumentēt indeksa avotu patiesību; monitorings, ja `has_more` pēc pēdējās lapas; inkrementāls sync nevis pilns list.

### PG-003 Aktīvie PRO pasūtījumi bez lapošanas

- **Statuss:** Atvērts (**lēmums Claude/Nils**).
- **Fails:rinda:** `lib/admin-orders-page-query.ts:77-81`
- **Risks:** Visi **neizpildītie** (un ne reversētie) vienmēr nonāk atbildē un DOM; izaugsmes scenārijā lapa kļūst smaga neatkarīgi no `limit`.
- **Ieteikums:** **lēmums Claude/Nils:** vai aktīvie paliek “vienmēr visi”, vai arī tie ar servera/limita griestiem.

### PG-004 Eksports atgriež visu pasūtījumu kopiju

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/api/admin/orders/export/route.ts:13-36`, `lib/admin-orders-backup` (izsaukums)
- **Risks:** Nav API limita; laika un atmiņas piks admin eksportā.
- **Ieteikums:** Eksports ar datumu diapazonu vai async job; brīdinājums UI par apjomu.

### PG-005 Meklēšana / filtri atiestata `limit` URL

- **Statuss:** Salabots (2. solis) - `patchAdminOrdersListSearchParams`, meklēšana/kārtošana vairs nedzēš `limit`.
- **Fails:rinda:** `components/admin/AdminOrdersTable.tsx:578-587`, `components/admin/AdminOrdersSearchBar.tsx:27`
- **Risks:** Pēc “Ielādēt vēl” lietotājs meklē un `limit` pazūd - izpildīto porcija atkal sarūk (nav stabila navigācijas stāvokļa).
- **Ieteikums:** Meklējot saglabāt `limit` vai pāriet uz API lapošanu, kur `q` neieskicē limitu.

### PG-006 Klienta filtri (krāsa, ingest) tikai uz jau lapotajiem datiem

- **Statuss:** Atvērts.
- **Fails:rinda:** `components/admin/AdminOrdersTable.tsx:912-931`, `1003+` (skaitītāji no `orders` prop)
- **Risks:** Paslēpti izpildītie ārpus `limit` neparādās filtrā; skaitītāji neatspoguļo pilnu arhīvu.
- **Ieteikums:** Skaitītāji no servera; filtri ar API vai pēc `q` ielādēt visu atbilstošo kopu.

### PG-007 vairāki fona ceļi atkārtoti sauc `listAdminOrders()`

- **Statuss:** Atvērts.
- **Fails:rinda:** piem. `app/api/admin/orders/unread-ids/route.ts`, `lib/admin-badge-counts.ts:38`, `app/api/admin/pro-today/route.ts:25`
- **Risks:** Tūkstošiem rindu vairākkārtīgi ik pēc pieprasījuma (nav kopīga lapota skata).
- **Ieteikums:** Vieglā indeksa kešs ar `etag`/TTL vai atsevišķi mikro API ar minimāliem laukiem.

### PG-008 IRISS pasūtījumi: pilns saraksts SSR + papildu pilni lasījumi

- **Statuss:** Atvērts (lēmums Claude/Nils / lapošana).
- **Fails:rinda:** `app/admin/iriss/pasutijumi/page.tsx:31-38`
- **Risks:** `listIrissPasutijumi`, `listIrissPdRows`, Autoparks - visa kolekcija katrā atvēršanā; liels HTML/JSON payload.
- **Ieteikums:** Saraksta API ar lapošanu; posmu signālus - no iepriekšēji aprēķināta indeksa.

### PG-009 IRISS pasūtījumi: nestabila kārtošana pēc `createdAt`

- **Statuss:** Salabots (2. solis) - `lib/iriss-pasutijumi-list-sort.ts` (`Date.parse` + id).
- **Fails:rinda:** `lib/iriss-pasutijumi-list-sort.ts`, `components/admin/IrissPasutijumiListClient.tsx`
- **Risks:** Vienāds laiks / tukšas virknes - secība mainās starp renderiem (nav `id` tie-breaker).
- **Ieteikums:** Pēc datuma `localeCompare` vai `Date.parse`, sekundāri `a.id.localeCompare(b.id)`.

### PG-010 IRISS pasūtījumi: budžeta kārtošanai nav sekundārā kritērija

- **Statuss:** Salabots (2. solis) - sekundāri marka (LV) un `createdAt` + id.
- **Fails:rinda:** `lib/iriss-pasutijumi-list-sort.ts`
- **Risks:** Vienāds budžets - neprognozējama secība.
- **Ieteikums:** Sekundāri `brandModel` ar `localeCompare(..., "lv")` vai `createdAt`.

### PG-011 IRISS pasūtījumi: drag-reorder izslēdz logu un rāda visu DOM

- **Statuss:** Atvērts (lēmums Claude/Nils).
- **Fails:rinda:** `components/admin/IrissPasutijumiListClient.tsx:408`, `420-422`
- **Risks:** Kad visi statusu filtri ieslēgti un nav meklēšanas, `irissWindowSlice` ir off - simtiem `<li>`.
- **Ieteikums:** Vilkšanas režīmā atsevišķa “kārtības” skats vai virtualizācija ar drag bibliotēku.

### PG-012 IRISS filtri/sort tikai `localStorage`, ne URL

- **Statuss:** Atvērts (URL nav esošā mehānisma - paliek localStorage).
- **Fails:rinda:** `lib/iriss-pasutijumi-status-filter.ts:4-129`, `components/admin/IrissPasutijumiListClient.tsx:290-306`
- **Risks:** Cits pārlūks/ierīce vai notīrīts storage - filtri pazūd; grūti dalīties ar saiti.
- **Ieteikums:** Opcionāli serializēt kritiskos filtrus `searchParams`.

### PG-013 Autoparks: pilns saraksts bez virtualizācijas

- **Statuss:** Atvērts (lēmums Claude/Nils).
- **Fails:rinda:** `app/admin/iriss/autoparks-v2/page.tsx:35-38`, `components/admin/iriss-autoparks-v2/AutoparksV2List.tsx:101-104`
- **Risks:** Katrs auto = rinda DOM; FPS un scroll pasliktinās pie simtiem.
- **Ieteikums:** Lapošana vai loga porcija kā pasūtījumos; saglabāt esošo kārtošanu serverī.

### PG-014 Autoparks: `process` kārtošana statusa iekšienē nedara secību

- **Statuss:** Atvērts (lēmums Claude/Nils / noklusējuma kārtošana).
- **Fails:rinda:** `lib/iriss-autoparks-v2-list.ts:60-61`, `148-152`
- **Risks:** Lietotājs izvēlas “Pēc statusa”, bet auto vienas sadaļas iekšienē paliek iepriekšējā secībā (tikai `statusChangedAt` grupējumā).
- **Ieteikums:** Skaidrot UI vai kārto pēc `statusChangedAt` arī `process` režīmā.

### PG-015 Pavadzīmes: pilns indekss tabulā

- **Statuss:** Atvērts.
- **Fails:rinda:** `components/admin/IrissPavadzimesListClient.tsx:366-368`, `454+`, `lib/iriss-pavadzimes-store.ts:452-459`
- **Risks:** Simti+ rindu; fona `refresh` pārlādē visu masīvu klientā.
- **Ieteikums:** Skata filtri serverī; lapošana pēc `view` (aktīvās / arhīvs) un meklēšanas.

### PG-016 Piedāvājumi: pilns saraksts vienā tabulā

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/admin/iriss/piedavajumi/page.tsx:19-20`, `components/admin/iriss-piedavajumi/PiedavajumiList.tsx:177`, `305+`
- **Risks:** Nav `irissWindowSlice`; visi PD rindās reizē.
- **Ieteikums:** Tāda pati loga/porciju shēma kā IRISS pasūtījumiem.

### PG-017 Radars: pilns saraksts bez loga

- **Statuss:** Atvērts (lēmums Claude/Nils).
- **Fails:rinda:** `lib/iriss-scan-page-data.ts`, `components/admin/IrissScanListClient.tsx:72`, `194-231`
- **Risks:** Visi radara ieraksti `<ul>`; meklēšana filtrē, bet bez augšējā limita.
- **Ieteikums:** `IRISS_ORDERS_LIST_PAGE` analogs vai kopīgs `iriss-list-window`.

### PG-018 Radars: nestabila kārtošana pēc `updatedAt`

- **Statuss:** Salabots (2. solis) - `compareIrissScanRowsByUpdatedDesc` + `list-sort`.
- **Fails:rinda:** `lib/iriss-scan-list-order.ts`, `lib/iriss-scan-store.ts`
- **Risks:** Identisks `updatedAt` - nepastāvīga secība.
- **Ieteikums:** Sekundāri `id`.

### PG-019 Loģistika: visi pasūtījumi vienā ielādē

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/admin/iriss/logistika/page.tsx:34`, `lib/iriss-logistics-store.ts` (`orders.json`)
- **Risks:** Viens liels JSON un klients tur visu `orders` masīvā (kartes, saraksti).
- **Ieteikums:** Aktīvo / arhīva sadalījums API; ielādēt detaļas pēc `id`.

### PG-020 Ātrie vērtējumi: tikai 80 no 200 bez “vēl”

- **Statuss:** Atvērts (**lēmums Claude/Nils**).
- **Fails:rinda:** `app/admin/(dashboard)/atras-vertesanas/page.tsx:76-79`
- **Risks:** Lietotājs neredz 81.-200. ierakstu bez koda maiņas / citas cilnes triks.
- **Ieteikums:** **lēmums Claude/Nils:** `slice` ar `limit` URL vai “Rādīt vēl”.

### PG-021 Ātrie vērtējumi: pilns `listPaidCheckoutSessions` VIN skaitīšanai

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/admin/(dashboard)/atras-vertesanas/page.tsx:34-35`
- **Risks:** Katra ātro vērtējumu lapa velk visus PRO pasūtījumus tikai atkārtošanās VIN marķierim.
- **Ieteikums:** Atsevišķs VIN indekss vai `repeatVin` cache.

### PG-022 Izmaiņu vēsture: visi ieraksti vienā GET

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/api/admin/change-history/route.ts:63-64`, `lib/admin-change-history-store.ts:180`
- **Risks:** Garai vēsturei (pasūtījums, pavadzīme) liels JSON un lēna modal_logs atvēršana.
- **Ieteikums:** `limit` + `cursor` API; UI “Rādīt vecākus”.

### PG-023 B2B partneri: vienā lapā visi partneri

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/admin/(dashboard)/partneri/page.tsx:18`, `lib/b2b-partner-store.ts:138-142`
- **Risks:** Mazs šodien; bez lapošanas augot pārsniegs ērtu tabulas izmēru.
- **Ieteikums:** Meklēšana + lapošana, kad partneru skaits > ~100. Kārtošana ar `lv` jau ir.

### PG-024 Google sesiju API: `sessions` bez API limita, audit saīsināts

- **Statuss:** Atvērts.
- **Fails:rinda:** `app/api/admin/google-sessions/route.ts:23-32`, `lib/admin-google-sessions.ts:38-39`
- **Risks:** Atbildē līdz 50 sesijām (cap store), bet UI jāparedz augošs saraksts; audits API atgriež tikai 100 (store 300).
- **Ieteikums:** Lapošana audit žurnālam; skaidrot UI “rāda pēdējos N”.

### PG-025 Sludinājumi (pozitīvs paraugs, bet atkarība no pilna skata)

- **Statuss:** Atvērts (referencējošs paraugs, nav regresijas testa).
- **Fails:rinda:** `components/admin/IrissListingVirtualList.tsx:36-52`, `app/admin/iriss/sludinajumi/page.tsx:14-15`
- **Risks:** Desktop OK ar virtualizāciju; joprojām būvē pilnu `items` masīvu serverī (aktīvā daļa). “Pazudušie” lazy - labs šablons citiem sarakstiem.
- **Ieteikums:** Pārnest šo shēmu uz Autoparku / PD / pavadzīmēm.

## Prioritāšu secība (īsumā)

1. **Augsta:** PG-001, PG-003, PG-008, PG-013, PG-015 (pilni saraksti operatīvajās plūsmās).
2. **Vidēja:** PG-005, PG-006, PG-011, PG-020, PG-021, PG-022.
3. **Zema / pieaugot:** PG-023, PG-024, nestabilā kārtošana (PG-009, PG-010, PG-018).

## Nākamais solis (ārpus šī PR)

Implementācijas PR pēc **lēmuma Claude/Nils** par lapas izmēriem un aktīvo pasūtījumu politiku; katram PG - tests no `lib/list-paging-audit.test.ts` (šobrīd `it.todo`).