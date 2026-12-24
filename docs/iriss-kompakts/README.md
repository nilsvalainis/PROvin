# IRISS admins kompakti, kā PRO

Izskats no `components/admin/ios/`, etalons ir PRO saraksts un PRO pasūtījuma lapa. Dati attēlos ir izdomāti, foto zīmēti.
Datu modelis, API, aprēķini, PDF, filtru un atbilstības loģika nav mainīti.

## Kāpēc IRISS šķita haotisks

| Iemesls | PRO | IRISS pirms | IRISS tagad |
| --- | --- | --- | --- |
| Pasūtījumu telefona ekrānā (390 x 844) maz | 6 (ar trim grupām) | 2 | 8 |
| Katrā kartītē septiņas vadīklas (trīs pogas, slēdzis, statuss, «···») | rinda un «···» | 42 pogas ekrānā | rinda un «···» |
| Vairāki melni čipi reizē, krāsains fons, cita galva | viens čips, viens fons | trīs un vairāk melni | viens čips, viens fons |
| Pasūtījuma lapā 12 šūnas ar trim teksta līmeņiem, tukšās rāda «Nav» | rindas | režģis | 2-4 rindas, tukšo nerāda |
| Pirmais sludinājums tikai zem kritērijiem, paskaidrojuma un ielādes paneļa | saturs uzreiz | 0 sludinājumu pirmajā ekrānā | 7 pasūtījumā, 5 kopējā lapā |
| Sludinājums kartītē ar foto visā platumā | rinda | 8912 px septiņiem auto | 844 px |
| Katram skatam savs izskats: žetoni, burbuļi, kartīte kartītē | viens | četri | viens |
| Paskaidrojumu teksti un tas pats divreiz (kritēriji divos blokos) | nav | ir | nav |

## Kur kas ir kodā

| Kas | Kur |
| --- | --- |
| Saraksts, rinda, darbību lapa | `IrissPasutijumiListClient.tsx`, `IrissPasutijumiListRow.tsx`, `IrissPasutijumiActionsSheet.tsx` |
| Rindas labā puse, čipu skati | `lib/iriss-pasutijumi-list-view.ts`, `lib/iriss-pasutijumi-status-filter.ts` |
| Pārskata rindas, «Trūkst», «Papildināt» | `lib/iriss-order-tiles.ts`, `components/admin/iriss-order/overview.tsx` |
| Sludinājuma rinda (pasūtījumā un kopējā lapā) | `components/admin/iriss-order/ListingRow.tsx`, `lib/iriss-listing-row.ts` |
| Sludinājuma lapa pasūtījumā | `components/admin/iriss-order/HitDetails.tsx` |
| Kopējā lapa un auto logs | `IrissSludinajumiListClient.tsx`, `IrissListDrawer.tsx` |

## Pasūtījuma lapas blīvums: trīs varianti

`varianti-390.webp`, no kreisās: PRO pasūtījums, A, B, C, līdzšinējais režģis.

- **A, ieviests:** kritēriji bez nosaukumiem («Dīzelis, automāts, universālis»). Viss svarīgais vienā ekrānā, īsākais (986 px).
- B: nosaukums pa kreisi, vērtība pa labi. Garākas vērtības lūst divās rindās (1030 px).
- C: mazs nosaukums virs vērtības. Vairāk teksta līmeņu (1094 px).

## Bija -> tagad

### Pasūtījumu saraksts

| Bija | Tagad |
| --- | --- |
| Zvanīt, WhatsApp, E-pasts | Rindas «···» (Zvanīt tikai telefonā, kā līdz šim) |
| Kritēriji | «···», atvērti uzreiz; arī budžets un jauda |
| Meklē / Nemeklē slēdzis | «···»; rindā redzams tikai «Nemeklē» |
| Statusa izvēlne | «···» -> Posms |
| «N jauni sludinājumi» | Rindā «5 jauni», atver no «···» |
| Piedāvājuma zīme (Apstiprināts, Noraidīts, Beidzies, atlikušais laiks) | Rindā pa labi |
| Nākamais solis, posma piezīme | «···» |
| Piespraust, Dzēst, Atjaunot pavelkot | Tāpat, arī «···» |
| Atvērt visas saites | «···» |
| Pārkārtošana (telefonā turot, datorā rokturis) | Tāpat; rokturis parādās, uzbraucot rindai |
| Čipi: vairāki posmi reizē | Čips rāda vienu skatu («Darbā» ir sākuma izvēle); vairāki posmi: «···» -> Rādīt posmus |
| Meklē, Visi, Miskaste | Čipi |
| Kārtot, Mēneša atskaite, eksports, Google kontakti, limiti | «···» augšā (eksports tagad arī telefonā); limiti arī rindā, ja tuvojas griestiem |
| Datorā kolonnas Klients, tālrunis, budžets, dati | Tāpat, 48 px rindās |

### Pasūtījuma lapa

| Bija | Tagad |
| --- | --- |
| Kartītes Auto, Nobraukums, Tehniski, Sēdvietas, Obligāti, Stāvoklis | Kritēriju rindas, pieskāriens atver to pašu sadaļu |
| Kartītes Klients, Budžets, Avanss, Rēķins, Kopā klientam, Piezīmes | Rindas; avanss un rēķins vienā |
| «Trūkst» katrā kartītē | Viena rinda «Trūkst: ...», ved tieši uz lauku |
| «Nav», «Nav norādīts» | Nerāda; pievieno caur «Papildināt» |
| «Kopā klientam 1 439,90 €» bez auto cenas | «Izmaksu tāme: Nav», līdz ir auto cena |
| Poga «Skatīt N sludinājumus» | Rinda «Sludinājumi» ar jauno skaitu |
| Pirmie trīs PD | Pirmais PD, visi ar «Auto aizņemts» un «Visi piedāvājumi» |

### Sludinājumi pasūtījumā

| Bija | Tagad |
| --- | --- |
| Kartīte ar foto, cenu, aprēķinu, zīmēm, statusiem, pogām | Rinda; pieskāriens atver lapu ar visu iepriekšējo |
| Klikšķis uz kartītes atver izsoli | Poga «Atvērt izsolē» sludinājuma lapā |
| Saglabāt, Nav interesanti | Pavilkšana pa labi un pa kreisi, datorā ikonas rindā, abiem arī lapā |
| Statusu grupas un cenas filtrs divās rindās un logā | Viena čipu rinda |
| Kritēriju josla un logs «Visi kritēriji» | Viena rinda virs sludinājumiem; atver «Filtri un ielāde» -> tās pašas pasūtījuma sadaļas |
| «Saglabāt un filtrēt», «Filtrs ieslēgts» | Čips «Pēc kritērijiem» |
| Tirgus ielāde, Atvērt meklētājā | «Filtri un ielāde» |
| Atbilstība, dublikāti, cenu vēsture, izmaiņu vēsture, portālu saites | Sludinājuma lapa |

Atverot sludinājumu, «Jauns» kļūst par «Skatīts», kā kopējā lapā.

### Kopējā sludinājumu lapa

| Bija | Tagad |
| --- | --- |
| Kartītes sarakstā, 40 lappusē | Rindas, aug ritinot |
| Režģis datorā | Paliek: «···» -> «Kartītes ar lieliem foto» |
| Filtru logs, klienta izvēle, kārtošana, aktīvo filtru josla | Viens logs «Filtri»; poga ir melna, ja filtrs ieslēgts; klienta filtrs redzams virs saraksta |
| Jaunas atbilstības | Čips «Atbilstības» |
| Nolasīt tagad, avotu statuss, izmaksu pieņēmumi, notīrīt sludinājumus | «···»; avotu statuss arī zem virsraksta |
| Favorīts, Nav interesanti | Pavilkšana, datorā ikonas; pēc paslēpšanas ir «Atsaukt» |
| Kopēt VIN, VIN SCAN, Izveidot radaru, dublikāti, ✓/✕ pa prasībām | Auto logs |
| Pasūtījuma detaļas, Izveidot piedāvājumu, avots, piezīme, aprēķins | Auto logs, kā līdz šim |
| VIN nolasīšana no foto datorā visām redzamajām kartītēm | Atverot auto (telefonā tā bija jau agrāk); režģī kā bija |

### Piedāvājumi, komunikācija, dokumenti

| Bija | Tagad |
| --- | --- |
| Vecās formas piedāvājums: Atvērt, Jauns PD, PDF, PDF bez attēliem, klienta saite | Rinda -> lapa ar tām pašām darbībām |
| Sludinājumu saites piedāvājumos | Rinda uz sadaļu «Sludinājumu saites» |
| Divas filtru rindas komunikācijā | Viena; kanālus bez ierakstiem nerāda |
| Nosūtīts, Klienta atbilde, Neatzīmēt | «Atzīmēt saziņu» |
| Šabloni | «Šabloni» |
| Piezīmes komunikācijā | Rinda «Piezīmes» pārskatā |
| Dokumentam Atvērt un Lejupielādēt (tā pati saite) | Rinda atver dokumentu |
| Līgums, tāme, piedāvājums zem «Ģenerēt» | Rindas |
| Foto albumi | Tāpat, bez paskaidrojuma |

## Mērījumi

| Lapas garums, px | 390 pirms | 390 pēc | 1280 pirms | 1280 pēc |
| --- | ---: | ---: | ---: | ---: |
| Pasūtījumu saraksts (16 darbā) | 3865 | 1641 | 1426 | 1090 |
| Pasūtījums | 1321 | 986 | 1205 | 1004 |
| Pasūtījuma sludinājumi (7) | 8912 | 844 | 4519 | 900 |
| Piedāvājumi | 844 | 844 | 900 | 900 |
| Komunikācija | 1575 | 915 | 937 | 969 |
| Dokumenti | 1133 | 844 | 1025 | 900 |
| Kopējā sludinājumu lapa (11) | 7615 | 1503 | 973 (ar iekšēju ritinātāju) | 932 |

Ekrāns ir 390 x 844 un 1280 x 900; īsākai lapai skaitlis ir ekrāna augstums. Salīdzinājumam: PRO saraksts 1075, PRO pasūtījums 2049 px.
Pirmajā telefona ekrānā pilnībā redzami 8 pasūtījumi (bija 2), 7 sludinājumi pasūtījumā (bija 0), 5 kopējā lapā (bija 0).
Telefonā nav pogu zem 44 px un nav sāniskas ritināšanas (320 un 390 px). Datorā ikonas «Saglabāt» un «Neder» rindā ir 36 x 44 px.
Pasūtījumam ar visiem kritērijiem un piedāvājumu naudas grupas apakšējās rindas ir nedaudz zem pirmā ekrāna.

## Attēli

- `pirms-cels-390.webp`, `pec-cels-390.webp`: PRO saraksts un pasūtījums, tad viss IRISS ceļš.
- `pec-tumss-390.webp`, `pec-320.webp`, `pirms-1280.webp`, `pec-1280.webp`, `varianti-390.webp`.

## Pārbaude

```
npm run e2e:build
node scripts/iriss-pasutijums/serve.mjs <datu mape>
node scripts/iriss-pasutijums/cels.mjs http://localhost:4600 - <mape> pec 320,390,1280 light,dark
node scripts/iriss-pasutijums/parbaude.mjs http://localhost:4600 <mape>
```

Sapludinot ar #1937 (`fix/izsolu-filtri-2`), konflikti ir `IrissOrderRoom.tsx` un `IrissSludinajumiListClient.tsx`. Vieta tā tekstiem: pielaide («km +12 000») - `ListingRow` īpašība `note`;
«Paslēpti N auto ārpus kritērijiem» - rinda tūlīt aiz `ListingRows`.

Nav izdarīts (2. kārta): Autoparks, Loģistika, Piedāvājumu saraksts.
