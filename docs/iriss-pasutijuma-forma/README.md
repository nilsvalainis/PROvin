# IRISS pasūtījuma lapa: kartītes ar vērtībām

Pārskata kartītes un iekšskatus aizstāja rindas, sk. `docs/iriss-kompakts/README.md`. Lauku un sadaļu tabula zemāk joprojām ir spēkā.

Lapas `/admin/iriss/pasutijumi/[id]` un `/new` pēc maketa `docs/maketi/iriss-pasutijuma-forma-23-12.html`.
Izskats no `components/admin/ios/` (sk. `docs/admin-ios-1/README.md`). Dati attēlos ir izdomāti.

Datu modelis, API, līguma, tāmes un PDF saturs un aprēķini nav mainīti.

## Kur kas ir kodā

| Kas | Kur |
| --- | --- |
| Kartīšu vērtības, «Trūkst», sadaļu nosaukumi | `lib/iriss-order-tiles.ts` |
| Tāmes ievade no melnraksta (forma, PDF, kartīte) | `lib/iriss-tame-view.ts` |
| Pārskats: galva, kartītes, ziņas | `components/admin/iriss-order/overview.tsx` |
| Sadaļu lauki (tie paši atvērtā un jaunā pasūtījumā) | `components/admin/iriss-order/sections.tsx`, `fields.tsx` |
| Jauna pasūtījuma ātrā forma | `components/admin/iriss-order/QuickForm.tsx` |
| Posmu josla, «Statuss un vēsture» | `components/admin/IrissOrderStagePath.tsx` |
| Izmaksu tāme | `components/admin/DzintarzemeTameSection.tsx` |
| Navigācija, skati (sludinājumi, piedāvājumi, komunikācija, dokumenti) | `components/admin/IrissOrderRoom.tsx` |
| Saglabāšana, rezerves kopija, konflikti, dzēšana | `components/admin/IrissPasutijumsEditor.tsx` |

Līdz 1023 px sadaļas un skati ir apakšlapas ar «Pasūtījums» atpakaļ (arī telefona žests). No 1024 px sadaļa atveras panelī blakus, skati - visā platumā.

## Kad rāda «Trūkst»

| Lauks | Kad vajadzīgs |
| --- | --- |
| Marka, gads, budžets, nobraukums, degviela, ātrumkārba, virsbūve | Meklējam, Piedāvāts |
| Sēdvietas | Meklējam, Piedāvāts, ja virsbūve ir minivens vai mikroautobuss |
| Klienta vārds, tālrunis | Vienmēr, izņemot Neaktīvs un miskastē |
| Avanss | Rezervēts, Ceļā; arī tad, ja ir datums bez summas |
| Rēķina numurs | Ja ir avansa summa vai datums |

Pārējie lauki bez vērtības rāda «Nav» vai «Nav norādīts» bez punkta. Jaunā pasūtījumā «Trūkst» nav nekur.

## Lauki

Visi lauki saglabājas ar to pašu autosaglabāšanu (900 ms) uz `PATCH /api/admin/iriss-pasutijumi/[id]`, jauns - `POST /api/admin/iriss-pasutijumi`.

| Lauks | Ierakstā | Bija | Tagad: kartīte -> sadaļa |
| --- | --- | --- | --- |
| Marka / modelis | `brandModel`, `criteria` | 1. solis | Auto -> Auto |
| Komplektācija | `modelExtension` | 1. solis | Auto -> Auto |
| Gadi no, līdz | `productionYears`, `criteria` | 1. solis | Auto -> Auto |
| Nobraukums no, līdz | `maxMileage`, `criteria` | 1. solis | Nobraukums -> Auto |
| Cena no, līdz; filtru cenas rinda | `totalBudget`, `criteria` | 1. solis | Budžets -> Budžets |
| Budžetā iekļauts | `budgetIncludes` | 2. solis | Budžets -> Budžets |
| Ar PVN atskaitīšanu | `dealVat21Required` | 2. solis | Budžets -> Budžets |
| Degviela, ātrumkārba, virsbūve, piedziņa | `engineType`, `transmission`, `bodyType`, `driveType`, `criteria` | 1. solis | Tehniski -> Tehniskie dati |
| Jauda, tilpums | `powerKw`, `criteria` | 1. solis | Tehniski -> Tehniskie dati |
| Durvis | `doors` | 1. solis | Tehniski -> Tehniskie dati |
| Sēdvietas | `seatCount` | 1. solis | Sēdvietas -> Tehniskie dati |
| Obligātās, vēlamās prasības (pogas un teksts) | `equipmentRequired`, `equipmentDesired` | 3. solis | Obligāti -> Prasības un krāsas |
| Bojājumi, maks. remonts, pārdevējs | `damageTolerance`, `maxRepairCostEur`, `sellerType` | 1. solis | Stāvoklis -> Prasības un krāsas |
| Vēlamās, nevēlamās krāsas, salons | `preferredColors`, `nonPreferredColors`, `interiorFinish` | 4. solis | Stāvoklis -> Prasības un krāsas |
| Piezīmes (līgumā) | `notes` | 5. solis | Piezīmes -> Piezīmes |
| Iekšējās piezīmes | `agentNotes` (+ `internalNotes`) | 5. solis | Piezīmes -> Piezīmes |
| Vārds, tālrunis (ar brīdinājumu), e-pasts, datums | `clientFirstName`, `clientLastName`, `phone`, `email`, `orderDate` | 6. solis | Klients -> Klients |
| Avansa summa, 200 / 500 / 1000 / cita, datums, samaksāts šodien, veids | `advance` | 6. solis | Avanss -> Avanss un finansējums |
| Rēķina nr., Rēķins PDF | `advance.invoiceNo` | 6. solis | Rēķins -> Avanss un finansējums |
| Klienta finansējums 20 / 50 / 100 / cits % | `clientFinancingPercent`, `dealClientFinancing20`, `dealClientFinancing100` | 6. solis | Avanss -> Avanss un finansējums |
| Līzings, PVN 21 %, depozīts, EKKI | `dealLeasingOrCredit`, `dealVat21Required`, `dealServiceStartDeposit`, `dealEkki` | 6. solis | Avanss -> Avanss un finansējums |
| Tāme: auto, VIN, gads, km, cena, PVN režīms, komisija A / B / C, pakalpojumi, kopsavilkums | `dzintarzemeTameDraft` | Pārskata apakšā | Kopā klientam -> Izmaksu tāme |
| Saites pa avotiem, «+ Izveidot», Nolasīt, platformu čipi, ALL | `listingLink*`, `listingLinksOther`, `ecarstradeLinksManual` | 1. solis un sānu josla | Rinda «Sludinājumu saites» |
| Posms | `listStatus`, `dealWorkflowStatus`, `statusHistory` | Galvene un «Statuss» | Posmu josla; «Statuss un vēsture» |
| Neaktīvs un iemesls | `listStatus`, `inactiveReason` | «Statuss», 1. solis | «···», «Statuss un vēsture» |
| Meklē / Nemeklē | `searchOverride` | Galvene | Slēdzis pārskatā un «Statuss un vēsture» |
| Apskates un dokumentu foto | `inspectionPhotos`, `documentPhotos` | Dokumenti | Rinda «Dokumenti un foto», nemainīts |
| Komunikācijas ieraksti | `communicationEvents` | Komunikācija | Rinda «Komunikācija», nemainīts |
| Piedāvājumi | `offers` | Piedāvājumi | Rinda «Visi piedāvājumi», nemainīts |

## Pogas un izvēlnes

| Bija | Tagad |
| --- | --- |
| Zvanīt, WhatsApp galvenē | Apaļās pogas augšā (tagad Zvanīt arī datorā), arī skatos un sadaļā «Klients» |
| WhatsApp lietotne (`whatsapp://`) sānu joslā | Klients -> «WhatsApp lietotne» (datorā) |
| E-pasts | «···» un sadaļā «Klients» |
| Līgums PDF (galvene, apakšējā josla) | «···», Dokumenti |
| Piedāvājums (apakšējā josla, pārskata apakša) | Rinda «Izveidot piedāvājumu» un «···» |
| Saglabāt (apakšējā josla, pārskata apakša, pie sadaļām) | Stāvoklis augšā katrā lapā; «···» -> Saglabāt. Lauki saglabājas paši |
| «Nav saglabāts», nav interneta | Rinda ar «Mēģināt vēlreiz» |
| Dzēst pasūtījumu | «···», tas pats apstiprinājums |
| Atjaunot no miskastes; rezerves kopija Atjaunot / Atmest; konflikts Apvienot / Ielādēt | Ziņas lapas augšā, tāpat |
| PDF neizdevās: vēlreiz, aizvērt | Ziņa lapas augšā |
| PD rindas virs lapas (`PdOrderStrip`) | Grupa «Piedāvājumi», pirmās trīs; arī «Auto aizņemts» |
| Cilnes Pārskats, Meklētājs, Piedāvājumi, Komunikācija, Dokumenti | Telefonā rindas un poga «Skatīt N sludinājumus»; datorā skatos cilnes paliek |
| «Pašreizējais solis», «Atvērt Meklētāju» | Poga «Skatīt N sludinājumus» |
| «Pasūtījums aizpildīts X no 5», «trūkst: ...» | «Trūkst» kartītēs |
| Finansējuma zīme galvenē | Kartīte «Avanss» |
| Statusa vēsture, platformas sānu joslā | «Statuss un vēsture», «Sludinājumu saites» |
| Google kontakts: stāvoklis, mēģināt vēlreiz | Sadaļa «Klients» |
| Tāme: Ģenerēt PDF, pievienot un noņemt pakalpojumu | Sadaļa «Izmaksu tāme» |
| Meklētājā: Visi kritēriji, filtrs, ielāde, statusi, cenas filtrs, sagatavot piedāvājumu u.c. | Skats «Sludinājumi», nemainīts |
| `/new`: soļu saites 1-6 | Visi galvenie lauki uzreiz; pārējie aiz četrām rindām |
| `/new`: Līgums PDF, Izveidot piedāvājumu, P1 / P2 | «···» |
| `/new`: Izveidot pasūtījumu, ⌘S | Poga augšā un apakšā, ⌘S |

Noņemts ar nolūku: markas logo galvenē, paskaidrojumu teksti laukos («* filtrē Meklētāju», «Valstis: DE, NL, BE» u.c.), pavilkšana starp cilnēm telefonā (tās vietā «atpakaļ» žests).
IRISS / PRO pārslēgs telefonā ir pasūtījumu sarakstā, tāpat kā PRO pasūtījumam.

## API izsaukumi (nemainīti)

| Izsaukums | Kad |
| --- | --- |
| `POST /iriss-pasutijumi`, `PATCH /[id]` | Izveide, autosaglabāšana, Saglabāt |
| `GET /[id]?images=thumbs` | Piedāvājumu bildes |
| `DELETE /[id]`, `POST /[id]/restore` | Miskaste |
| `GET /[id]/print` | Līgums PDF, Rēķins PDF |
| `POST /[id]/dzintarzeme-tame` | Tāmes PDF |
| `GET /iriss-settings` | Komisijas likmes (tagad ielādē pārskats) |
| `POST /[id]/google-contact` | Google kontakts |
| `POST /[id]/read-listing`, `GET /[id]/room-hits` | Saites nolasīšana, sludinājumi |
| `GET /[id]/client-links`, `POST /[id]/offer/[offerId]/client-link` | Klienta saites |
| `GET /[id]/offer/[offerId]/print`, `POST /[id]/offers` | Vecie piedāvājumi |
| `POST /iriss-piedavajumi` | Jauns PD no vecā vai sludinājuma |
| `GET /[id]/generated-document/[docId]` | Saglabātie dokumenti |
| `PATCH /iriss-listings/match-status`, `PATCH /iriss-listings/dismiss` | Sludinājuma statuss, paslēpt |

## Jauns pasūtījums

Pirmā automātiskā saglabāšana (kā agrāk) izveido ierakstu un pāriet uz `/[id]`. Lai rakstīšana neapstātos pusceļā, adresē ir `?jauns=1`, un forma paliek tā pati līdz «Gatavs».
«Izveidot pasūtījumu» uzreiz atver pārskatu.

## Pārbaude

```
npm run e2e:build
node scripts/iriss-pasutijums/serve.mjs <datu mape>
node scripts/iriss-pasutijums/capture.mjs http://localhost:4600 <mape> pec 320,390,1280 light,dark
node scripts/iriss-pasutijums/parbaude.mjs http://localhost:4600 <mape>
```

Serveris strādā ar izdomātu vidi (`e2e/support/env.mjs`), ārējie pieprasījumi ir bloķēti.
`pirms-*` ir `feat/admin-ios-1`, `pec-*` ir šis zars.

| Lapas garums, px | 320 pirms | 320 pēc | 390 pirms | 390 pēc | 1280 pirms | 1280 pēc |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pilns pasūtījums | 8973 | 1583 | 8384 | 1476 | 4269 | 1316 |
| Daļējs | 8723 | 1422 | 8131 | 1340 | 4020 | 1224 |
| Tukšs | 8717 | 1303 | 8107 | 1259 | 3989 | 1143 |
| Ļoti gari teksti | 8755 | 1875 | 8154 | 1803 | 4264 | 1513 |
| Jauns (/new) | 5039 | 2115 | 4653 | 2050 | 2643 | 1133 |

Attēlos no kreisās: pilns, daļējs, tukšs, ļoti gari teksti, `/new` (1280 px: pilns un `/new`, bez sānjoslas). `pec-sadalas-390-*` - visas sadaļas.
Sāniskas ritināšanas nav nevienā platumā. Telefonā pogas zem 44 px palikušas tikai sludinājumu kartītēs (viena katrā).
