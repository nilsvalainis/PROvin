# Admin sarakstu meklēšana, filtri, kārtošana un lapošana

Audits (1.-2. solis): testi, dokumentācija, kopīga meklēšanas loģika `lib/admin-list-search.ts`.

Datums: 2026-12-04. Tests: `lib/admin-list-search-audit.test.ts`, `lib/admin-list-search.test.ts`, `lib/iriss-admin-list-search.test.ts`. Zināmo P2 defektu skaits: `LIST_SEARCH_KNOWN_DEBT_COUNT` (= 0).

## Kopsavilkums

| Apgabals | Meklēšana | Filtri | Kārtošana | Lapošana | Galvenā atsauce |
| --- | --- | --- | --- | --- | --- |
| PRO pasūtījumi | Jā, `foldSearchText` | Aktīvie augšā + arhīva `limit` | `newest` / `oldest` pēc `created` | Servera `limit` (50…5000) | `lib/admin-orders-page-query.ts` |
| Globālā meklēšana | Jā, PRO + IRISS ieraksti | Sadaļas | Grupas | Max 8 trāpījumi | `lib/admin-global-search.ts` |
| IRISS pasūtījumi | Jā, bet vājāka nekā PRO | Posms, Miskaste, «Meklē» | localStorage + pin | Viss ielādēts serverī | `lib/iriss-pasutijumi-list-row.ts`, `IrissPasutijumiListClient.tsx` |
| IRISS LIST | Jā (komponente) | URL + localStorage | URL `sort` | Viss klientā | `lib/iriss-listings-list-view.ts`, `IrissSludinajumiListClient.tsx` |
| Autoparks v2 | Jā | Īpašnieks, statuss, arhīvs | `sortAutoparksV2Rows` | Sadaļas / plakans | `lib/iriss-autoparks-v2-list.ts` |
| IRISS Radars | Jā (komponente) | - | Manuāla secība | Viss | `IrissScanListClient.tsx` |
| Pavadzīmes | Nav teksta | Skati Aktīvās/Arhīvs | `sortWaybillsNewestFirst` | Viss | `IrissPavadzimesListClient.tsx` |
| B2B Partneri (admin) | Nav | Nav | Nav | Nav | `app/admin/(dashboard)/partneri/page.tsx` |
| B2B demo pasūtījumi | Nav teksta | `status` | `createdAt` | `page` + `limit` | `lib/b2b-demo-order-list.ts` |
| Partnera arhīvs | VIN, datums, produkts | Kombinācija | - | Klientā | `lib/b2b-partner-archive-search.ts` |
| Klienti «Klients ▾» | Jā, `fold` | Izņem miskasti | Jaunākie | - | `lib/iriss-offer-client-picker.ts` |
| VIN SCAN vēsture | Nav | - | Laiks | Max 15 | `lib/vin-scan/camera-vin.ts` |

**Etalons meklēšanai:** `foldSearchText` + visi vārdi (`adminOrderMatchesQuery`) PRO pasūtījumos un globālajā meklēšanā.

## PRO pasūtījumi

**Fails:** `lib/admin-orders-page-query.ts` (testi arī `lib/admin-orders-page-query.test.ts`).

- Garumzīmes: `foldSearchText` (`41:43:lib/admin-orders-page-query.ts`).
- VIN: vismaz 3 zīmes, atstarpes/defises noņemtas (`63:65:lib/admin-orders-page-query.ts`).
- Vairāki vārdi: katram jāsakrīt (`70:70:lib/admin-orders-page-query.ts`).
- Lapošana: neizpildītie vienmēr pilnā apjomā augšā; izpildītie `limit` (noklusējums 50, mobilā 0 tad +5) (`73:81:lib/admin-orders-page-query.ts`).
- URL: `parseAdminOrdersQuery` - `q` max 100, `limit` līdz 5000, noapaļošana uz `pageSize` (`21:37:lib/admin-orders-page-query.ts`).
- Datums: kārto tikai pēc Unix `created`, ne jaukti string formāti (datums nav meklēšanas laukā).

Nav konstatētu P1 defektu šajā modulī.

## Globālā meklēšana

**Fails:** `lib/admin-global-search.ts`, katalogs `lib/admin-global-search-load.ts`.

- PRO rindas izmanto `adminOrderMatchesQuery`.
- Citi ieraksti: `foldSearchText` + VIN sufikss no 6 zīmēm (`153:167:lib/admin-global-search.ts`).
- IRISS pasūtījumi katalogā iegūst tekstu no vārda, tālruņa, markas (`75:88:lib/admin-global-search-load.ts`) - globālā meklēšana atradīs «berzins», pat ja saraksta meklēšana nē (skat. defektu #1).

## IRISS pasūtījumi

**Meklēšana:** `irissListRowMatchesQuery` (`136:153:lib/iriss-pasutijumi-list-row.ts`).

| ID | Prioritāte | Apraksts | Vieta | Ieteikums |
| --- | --- | --- | --- | --- |
| 1 | P2 | Meklēšana bez diakritikas: «berzins» neatrod «Bērziņa» | `lib/iriss-pasutijumi-list-row.ts:137-152` | Lietot `foldSearchText` / kopīgu `fold` kā `iriss-offer-client-picker.ts:30-31` |
| 2 | P2 | Nav vārdu AND: «anna golf» neatrod, ja vārdi nav blakus virknē | `lib/iriss-pasutijumi-list-row.ts:153` | Sadalīt vaicājumu pa vārdiem kā PRO |
| 3 | P3 | VIN meklēšana neignorē atstarpes vaicājumā | `lib/iriss-pasutijumi-list-row.ts:143` | Normalizēt VIN lauku un vaicājumu |

**Filtri:** `irissListRowVisible` - posmi, miskaste, «Meklē» (`167:176:lib/iriss-pasutijumi-list-row.ts`). Kombinācijas darbojas klientā; serveris atdod visus pasūtījumus (`listIrissPasutijumi({ includeDeleted: true })` lapā) - filtrs neslēpj datus, ko serveris nav atdevis.

**Kārtošana:** `sortCore` komponentē - ISO `createdAt`, `localeCompare(..., "lv")` markai, budžets caur `parseIrissOrderBudget` (komats/string) (`95:118:components/admin/IrissPasutijumiListClient.tsx`). Tukšs budžets beigās.

## IRISS LIST (sludinājumi)

**Kārtošana / URL (tīrs lib):** `lib/iriss-listings-list-view.ts` - null cenas/km/gads beigās; `parsePriceBound` komats; `applyListingListQuery` noklusējumus neraksta URL.

| ID | Prioritāte | Apraksts | Vieta | Ieteikums |
| --- | --- | --- | --- | --- |
| 4 | P2 | Meklēšana bez diakritikas | `components/admin/IrissSludinajumiListClient.tsx:717-754` | Iznest meklēšanu `lib/` ar `foldSearchText` |
| 5 | P2 | Meklēšana: viens `includes(q)`, ne vārdu AND | `components/admin/IrissSludinajumiListClient.tsx:752-754` | Sadalīt `q` pa vārdiem |

**Filtri:** avoti, cena, pasūtījums, slēpt tehniku/budžetu - kombinācijas klientā; dati no pilna `vehicles` masīva (nav servera lapas limita slēpšanas riska šajā skatā).

**Veiktspēja:** kārtošana/filtri testēti lib; 5000+ ierakstu sludinājumu meklēšana komponentē šajā solī nav izmērīta (tikai PRO `queryAdminOrderRows` sintētiski).

## Autoparks v2

**Fails:** `lib/iriss-autoparks-v2-list.ts` (`123:142`).

| ID | Prioritāte | Apraksts | Vieta | Ieteikums |
| --- | --- | --- | --- | --- |
| 6 | P2 | «skoda» neatrod «Škoda» titulā | `filterAutoparksV2Rows:127-141` | `foldSearchText` uz `hay` un vārdu daļām |

Pozitīvi: atstarpes markā/modelī, numurzīme bez defises, daļējs VIN (esošie testi `lib/iriss-autoparks-v2-list.test.ts`).

Kārtošana: `localeCompare(..., "lv")` markai; tukšs datums/summa beigās (`60:77`).

## IRISS Radars

| ID | Prioritāte | Apraksts | Vieta | Ieteikums |
| --- | --- | --- | --- | --- |
| 7 | P3 | Meklēšana tikai `toLowerCase().includes` | `components/admin/IrissScanListClient.tsx:102-103` | Kopīgs fold |

## Pavadzīmes un B2B

| ID | Prioritāte | Apraksts | Vieta | Ieteikums |
| --- | --- | --- | --- | --- |
| 8 | P3 | Auto izvēles dialogs: bez garumzīmju | `lib/iriss-waybill-trade-cars.ts:72-78` | `foldSearchText` |
| - | lēmums | Galvenajā pavadzīmju sarakstā nav teksta meklēšanas | `IrissPavadzimesListClient.tsx` | Vai vajag (Nils/Claude) |
| - | lēmums | Admin B2B Partneri bez meklēšanas | `partneri/page.tsx` | Vai vajag pieaugot sarakstam |
| - | lēmums | VIN SCAN vēsture: 15 ieraksti, bez meklēšanas | `lib/vin-scan/camera-vin.ts:105-151` | Pietiek vai paplašināt |

**B2B demo lapošana:** `paginateB2bDemoOrderIndex` - pēdējā lapa, tukša lapa pēc `total`, tenant izolācija (zaļi testos).

**Partnera arhīvs:** datums pēc Europe/Riga dienas (`18:30:lib/b2b-partner-archive-search.ts`); VIN `normalizeVin`; produkts + datumu diapazons.

## Klienti

**IRISS piedāvājuma forma «Klients ▾»:** `filterIrissOfferClientOptions` jau lieto diakritikas noņemšanu un vārdu AND (`53:57:lib/iriss-offer-client-picker.ts`). Laba atsauce refaktoram.

**PRO pasūtījuma klienta karte:** nav atsevišķa saraksta meklēšanas - tikai saistīto pasūtījumu saraksts.

## VIN SCAN vēsture

`parseVinScanHistory`, `mergeVinScanHistory`, `pushVinScanHistory` - derīgs VIN, jaunākais augšā, max 15. Nav meklēšanas UI.

## Lapošanas un datu robežas

- **PRO:** klienta `limit` nevar parādīt izpildītos, ko serveris nav ielādējis, jo meklēšana filtrē pēc pilna indeksa serverī pirms `limit` uz izpildītajiem.
- **IRISS pasūtījumi / LIST:** pilns komplekts no servera/Blob - klienta filtrs neizslēdz «aizmirstos» ierakstus limita dēļ.
- **B2B demo:** API `page`/`limit` - pārbaude testos.

## 2. solis (izdarīts šajā zarā)

- `lib/admin-list-search.ts` - `foldSearchText`, `adminListMatchesSearchQuery` (VIN, numurzīme, vārdu AND, opcija `compactHay`)
- Pieslēgts: PRO (`adminOrderMatchesQuery`), IRISS pasūtījumi, Autoparks, LIST/Radars (`lib/iriss-admin-list-search.ts` + komponentes), pavadzīmju auto izvēle, «Klients ▾»

## Atvērti produkta lēmumi (`it.todo` testos)

- Pavadzīmju galvenais saraksts bez teksta meklēšanas
- B2B Partneri admin bez filtra
- VIN SCAN vēsture max 15 bez meklēšanas

## Tests

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx vitest run lib/admin-list-search-audit.test.ts
```

Ziņai: Andris