# Admins telefonā, iOS slānis (1. kārta)

Saraksts, pasūtījuma lapa un Ātrā pārbaude telefonā (zem 1024 px). Kopīgs pamats: `components/admin/ios/`.
Visi dati attēlos ir izdomāti. Mērīts Chromium, telefona režīms, 844 px augsts ekrāns.

## Kā slānis uzbūvēts

| Kas | Kur |
| --- | --- |
| Krāsas, izmēri (gaišs un tumšs) | `tokens.css` - vienīgais avots pārveidotajās lapās un pavadzīmēs |
| Komponentes | `ui.tsx` (lapa, virsraksts, grupa, rinda, segmenti, meklēšana, čipi, lauks, slēdzis, lapa no apakšas, apakšējā josla, stāvokļi) |
| Apakšlapas ar «Atpakaļ» | `subpages.tsx`, `useIosBack.ts`, `lib/admin-ios-back.ts` |
| Esošie bloki jaunajā izskatā | `legacy.css` - vecie mainīgie un klases kartēti uz tokeniem, bloku kods nemainās |

Apakšlapas saturs, reiz atvērts, vairs netiek noņemts no lapas - tikai paslēpts. Tāpēc iesākts teksts, autosave un ielādes turpinās arī pēc «Atpakaļ».

768-1023 px platumā saturs ir telefona izkārtojumā, bet sānjosla ar visām sadaļām paliek.

## Platums (px)

| Kas, 390 px ekrāns | Pirms | Pēc |
| --- | ---: | ---: |
| Pasūtījumu saraksts, grupa | 358 | 358 |
| Pasūtījuma lapa, bloks | 336 | 358 |
| CSDD teksta lauks | 320 | 358 |
| CSDD tabula | 318 | 358 |
| Ātrā pārbaude, lauks | 326 | 358 |
| Ātrā pārbaude, rezultāts | 370 (kartītes ar 10 px atkāpi) | 358 |

Citos platumos pēc: 320 -> 288, 430 -> 398. Sāniskas ritināšanas nav nevienā platumā.

## Garums (px)

| Lapa, 390 px | Pirms | Pēc |
| --- | ---: | ---: |
| Saraksts (8 pasūtījumi) | 1978 | 1031 |
| Tukšs pasūtījums | 2648 | 1235 |
| Bagāts pasūtījums, atverot | 3488 | 1993 |
| Bagāts pasūtījums, viss atvērts vienā lapā | 70 234 | nav vajadzīgs, katrs avots savā lapā |
| CSDD apakšlapa, 60 nobraukuma rindas | - | 6218 |
| AutoDNA apakšlapa | - | 2535 |
| Avotu komentāri | - | 1022 |
| Ātrā pārbaude, forma | 906 | 924 |
| Ātrā pārbaude, rezultāts | 3722 | 2855 |

Bagātais paraugs: visi avoti, 60 nobraukuma rindas, foto grupas. Pasūtījuma lapa = 2,4 ekrāni, tukša 1,5.
Pārbaudes rezultāts paliek garš (3,4 ekrāni): maketa grupas un visi avoti ir vienā lapā.
Forma ir par 18 px garāka, jo zem tās ir pēdējās pārbaudes.

Pogas zem 44 px (390 px): saraksts 13 -> 0, pasūtījums 6 -> 0 (viss atvērts: 618), pārbaudes rezultāts 3 -> 0.

## Pogu pārbaude

Automātiski savākti visi pogu, saišu un lauku nosaukumi abās versijās, atverot katru rindu, apakšlapu un lapu no apakšas
(`scripts/admin-ios/pogas.mjs`), un salīdzināti; atlikums pārbaudīts ar roku pret `admin-ios-audits-2026-12-pogas.md`. Neviena funkcija nav noņemta.

| Bija (telefonā) | Tagad |
| --- | --- |
| Saraksts: krāsu filtri, neapmaksāti, meklēšana, kārtošana | Čipi un meklēšana augšā; kārtošana zem «···» |
| Saraksts: avotu filtri, steidzamie, eksports, jauna / klienta / Business saite | «···» un «+» augšā |
| Saraksts: kartītes «···» (rezultāts, izpildīts, dzēst u.c.) | Rindas «···», tās pašas darbības |
| Saraksts: kārtošana Jaunākie / Vecākie | Aktīvie vienmēr Kavē / Šodien / Vēlāk pēc termiņa; Jaunākie / Vecākie zem «···» kārto izpildītos |
| Pasūtījums: cilnes Dati / Komentāri / Kopsavilkumi | Rindas «Avoti», «Avotu komentāri», «Kopsavilkumi» |
| Pasūtījums: sakļauti avotu bloki | Rinda katram avotam, bloks savā apakšlapā; tukšie zem «Bez datiem» |
| Bloks: atvērt, sakļaut, pilnekrāns | Rinda un «Atpakaļ» (apakšlapa jau ir pilnā ekrānā) |
| «Rādīt laukus», «Nodzēst laukus», ielādes, PDF augšupielāde, tabulas, foto | Tās pašas vadīklas apakšlapā |
| Rezultāts, piezīme, termiņš, maksājums | Pirmā grupa pārskatā |
| Klients, klienta komentārs, vēsture, pielikumi, bojājumu foto, atsauksme | Grupa «Pasūtījums» |
| Brīdinājumi augšā | «Uzmanību»: pirmie trīs, pārējie savā lapā |
| Josla: Kopēt VIN, VIN SCAN, PDF, Sūtīt, Vairāk | Tāpat |
| «Sūtīt atskaiti» un «Nosūtīt klientam» divās vietās | Viena «Sūtīt», tajā abas darbības (dīlera pasūtījumam - trīs) |
| PDF logs: katrai versijai LV / EN / RU / DE pogas | Valoda segmentos, zem tās versijas; + Extra, Signāli, Priekšskats, drukājamā, OEM |
| «Vairāk»: melnraksts, izsoļu PDF, FLASH MAX, rezerves, Copilot, frāzes, WhatsApp, maksas avoti | «Vairāk», tās pašas |
| Dīlera atskaites panelis | Rinda «Dīlera atskaite» |
| VIN pārbaude: «Sludinājums un ārvalstu nr.» / «Tikai VIN» | Vienā formā; numuri zem «Citi numuri» (telefonā tagad arī NL, LT, FI, UK, SE) |
| VIN pārbaude: kamera, pēdējie skenējumi, vēsture ↺ | Kamera laukā, «Pēdējās pārbaudes», «Visi skenējumi» zem «···» |
| Rezultāts: skenēt no jauna, kopēt, JSON, atkārtot, Traficom | «···» |
| Rezultāts: izveidot manuālo pasūtījumu | Galvenā melnā poga |
| Rezultāts: avotu detaļas, tukšie, saites | Rindas, detaļas lapā no apakšas |
| e.csdd, LTAB, SMS izziņa, maksas pakalpojumi | Grupas «Latvija» un «Maksas pakalpojumi», apstiprinājums pirms maksas palicis |
| Dīlera dati | Segments «Dīlera dati»; saraksta filtri lapā no apakšas |
| Avotu stāvoklis | «···» -> «Avotu stāvoklis» |

Jaunums telefonā (agrāk tikai datorā): avotu un maksas avotu izvēle, stāsta potenciāls ar iemesliem, mūsu arhīvs, CSV eksports.

## Datorā

Pikseļu salīdzinājums ar `main` (`scripts/admin-ios/salidzini.mjs`, 1280 px): pasūtījums un Ātrā pārbaude vienādi. Pavadzīmju lapa vienāda 390 un 1280 px.
Apzināti mainīts (audita 7. sadaļas lēmumi): pasūtījuma un konsultācijas cilnes vairs nav sticky; paraugu pasūtījumus neskaita sānjoslas skaitlī un rīta kopsavilkumā.

## Attēli

`pirms-*` ir `main`, `pec-*` ir šis zars. `sagatave-*` - vairāki skati kopā.

Pārtaisīt: `npm run e2e:build`, palaist `node e2e/support/stack.mjs`, tad `node scripts/admin-ios/capture.mjs http://localhost:4600 http://127.0.0.1:4510 <mape> pec 320,390,430,1280 light,dark`.

## Pogu uzskaites piezīme

Skripts pēc nosaukuma neatrod ap 150 no 1581 vecajiem elementiem. Tie ir: FLASH MAX izvēlnes rindas (lapu skripts neatver, pārbaudīta ar roku), PDF pogas katrai valodai (tagad segmenti), «Atvērt / Sakļaut / Pilnekrāns» un bloku virsraksti ar statusu (tagad rindas), kā arī datora joslas pogas, kas telefonā jau agrāk bija paslēptas.
