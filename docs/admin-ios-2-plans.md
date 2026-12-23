# Admins kā iOS: viena sistēma visām lapām

Datums: 23.12.2026. Tikai maketi un plāns, admina kods nav mainīts. Ievieš pēc Nila «jā».

Maketi: atver [docs/maketi/admin-ios-2/index.html](maketi/admin-ios-2/index.html) pārlūkā (vai telefonā). Visi dati izdomāti.
Šo failu un HTML uzbūvē `node docs/maketi/admin-ios-2/avots/build.mjs`; ar roku nelabot. Būve apstājas, ja kādam `app/admin/**` maršrutam nav maketa vai saite nestrādā.

- 59 maršruta faili (lapas, ielāde, 404) kodā, visi piesaistīti 77 maketu ekrāniem.
- Bāze: PR #1903 (audits un trīs maketi) un ieviestā pavadzīmju lapa `components/admin/waybill-ios/`.
- Neskarts: klienta PDF un atskaites, klienta piedāvājuma skats, A4 cenu lapa, servisa lapas druka.

## Pakas

| Paka | Maketi | Faili ar veco stilu | Vecā stila vietas tagad |
| --- | --- | --- | --- |
| 1. Pamats un Pavadzīmes | 8 (8 S, 0 M, 0 L) | 11 | 231 |
| 2. PRO ikdiena | 6 (4 S, 1 M, 1 L) | 38 | 602 |
| 3. PRO pasūtījuma lapa | 1 (0 S, 0 M, 1 L) | 159 | 3180 |
| 4. Pārbaudes | 7 (1 S, 3 M, 3 L) | 39 | 1222 |
| 5. PRO pārvaldība | 18 (10 S, 8 M, 0 L) | 45 | 895 |
| 6. Loģistika | 4 (2 S, 1 M, 1 L) | 16 | 365 |
| 7. Autoparks | 11 (6 S, 3 M, 2 L) | 27 | 456 |
| 8. IRISS pasūtījumi un piedāvājumi | 12 (5 S, 4 M, 3 L) | 42 | 665 |
| 9. IRISS meklēšana un palīglapas | 10 (3 S, 6 M, 1 L) | 38 | 569 |

S - maina izskatu, loģika tā pati. M - sadaļas pārceltas uz lapām no apakšas. L - lapu pārkārto, sadala vairākos PR.
Pakas ar vairāk nekā 25 failiem pirms sākuma jāsaskaņo ar Nilu (`docs/resursu-sadale.md`).

Secība: 1. paka vienmēr pirmā, jo pārējās lieto tās komponentes. Pēc tam pakas ir neatkarīgas; 2. un 3. ir Nilam redzamākās.

### Kad paka ir gatava

1. Pakas pārbaude `vecais-stils.mjs` neatrod nevienu vietu. Tā ir grep pēc vecajām klasēm, mainīgajiem, ierakstītām krāsām, biezām kreisajām malām un sticky. Katrs admina fails pieder tieši vienai pakai, tāpēc jauns fails nevar palikt neievērots.
2. Katra poga no «Tagad» ir jaunajā lapā vai ailē «Kur pārcelts». Salīdzina ar [pogu sarakstu PR #1903](https://github.com/nilsvalainis/PROvin/pull/1903). IRISS lapām tāda saraksta vēl nav: to izveido pakas pirmajā solī, pirms maina kodu.
3. Ekrānattēli 320, 390 un 1280 px, gaišs un tumšs: nekas neiziet no ekrāna, mērķi vismaz 44 px.
4. Esošie testi, tsc un CI zaļi. Vecie CSS faili no saraksta izdzēsti tajā pašā PR.
5. Pakas pārbaude paliek CI, lai vecais stils neatgrieztos.

### 1. Pamats un Pavadzīmes

- Jauns fails app/admin/admin-ui.css: tikai tokeni (prefikss --a-).
- Jauna mape components/admin/ui/: 13 komponentes no pavadzīmju ui.tsx.
- Pavadzīmes, ielāde, kļūda un 404 pāriet uz tām. Izskats pavadzīmēs nemainās, tikai fonts Inter.
- Vecā pavadzīmju forma partnera sākumā un Autoparkā nomainīta ar jauno.
- Beigās dzēš: IrissWaybillMobileForm.tsx un tās stila fails.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Nav atrasts<br>`/admin/not-found`<br>`/admin/[...nav]`<br>`/admin/orders/[sessionId]/not-found` | Vecais stils. | Kopīgais tukšais stāvoklis. | - | S |
| Ielāde un kļūda<br>`/admin/loading`<br>`/admin/iriss/loading` | Divi ielādes skeleti, vairāki kļūdu izskati un dzeltenas joslas. | Viena ielāde, viena kļūda ar «Mēģināt vēlreiz», viena paziņojuma josla. | - | S |
| Pavadzīmes<br>`/admin/iriss/pavadzimes` | Jau jaunajā izskatā, bet krāsas un burti definēti tikai šai lapai. | Izskats nemainās. Tokeni pāriet uz kopīgo failu, no tā tos ņem visas lapas.<br>Fonts: Inter, kā pārējā adminā. | - | S |
| Jauna pavadzīme<br>`/admin/iriss/pavadzimes (forma)` | Jaunajā izskatā (lapa no apakšas). | Paliek. Tā pati forma arī Autoparkā un partnera sākumā, kur tagad ir vecā. | - | S |
| Pavadzīmju kalendārs<br>`/admin/iriss/pavadzimes (Kalendārs)` | Datorā tabula, telefonā kartītes citā stilā. | Rindas pa dienām. | - | S |
| Pavadzīmju arhīvs<br>`/admin/iriss/pavadzimes (Arhīvs)` | «Vēsture» pēc VIN ir tikai datorā. | Vēsture pēc VIN arī telefonā. | PDF, Atkārtot, Dzēst, Pasūtījums: ieraksta lapā. | S |
| OCTA un apliecības<br>`/admin/iriss/pavadzimes (OCTA un apliecības)` | Jaunajā izskatā. | Paliek. | - | S |
| Saruna par pavadzīmēm<br>`/admin/iriss/pavadzimes (Saruna)` | Atsevišķs logs ar savu stilu. | Tās pašas krāsas un lauki. | - | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 1
```

### 2. PRO ikdiena

- Čaula, Sākums, Vairāk, Meklēt, Rīta kopsavilkums.
- Pasūtījumi un Neapmaksātie.
- Kopīgās pogas un logi, ko lieto visas PRO lapas.
- Beigās dzēš: app/admin/mobile/pro-*.css, menu-grid.css, workspace-switch.css.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Sākums<br>`/admin/pro` | Stikla kartītes ar ēnām un gradientu.<br>Cipari dažādās krāsās, režģis divās kolonnās, «Visas sad…» nogriezts. | Viens saraksts: vispirms darbi, tad sešas biežākās sadaļas.<br>Statuss ir punkts, skaitlis melns. | Režģa kārtošana un logrīki: «Pielāgot sākumu».<br>Izmaksas, Statistika, Teksti un pārējās: «Visas sadaļas». | M |
| Vairāk<br>`PRO izvēlne «Vairāk»` | Pilnekrāna slānis ar savu stilu; skaitlis 22 nav saprotams.<br>Dīlera dati un Konsultācijas izvēlnē nav. | Parasta lapa ar grupām.<br>Skaitļi tikai pie konkrētas sadaļas.<br>Viens nosaukums katrai sadaļai visur. | Dīlera dati un Konsultācijas tagad redzamas arī šeit. | S |
| Meklēt<br>`Meklēšanas logs (PRO un IRISS)` | Bez teksta, ja nekas nav atrasts. | Tās pašas rindas kā sarakstos.<br>Tukšs rezultāts: «Nekas nav atrasts». | - | S |
| Rīta kopsavilkums<br>`/admin/kopsavilkums` | 20 ierakstītas krāsas, dzeltenas un sarkanas kartītes. | Četri skaitļi un rindas pa grupām.<br>Auto nosaukums, nevis VIN. | - | S |
| Pasūtījumi<br>`/admin/dashboard`<br>`/admin (pāradresē)` | Rinda 116 px, redzami četri pasūtījumi.<br>Līdz desmit žetoniem rindā.<br>Paraugi ieskaitīti kavējumos. | Grupas Kavē, Šodien, Vēlāk; redzami septiņi.<br>Rindā auto, produkts, termiņš.<br>Datora iestatījumi pieejami arī telefonā. | Zvanīt, E-pasts, PDF, Labot summu un laiku, Dzēst: pasūtījuma lapā un velkot rindu pa kreisi vai pa labi.<br>Steidzami, filtri, eksports: «···».<br>Klienta un Business saite: «+». | L |
| Neapmaksātie<br>`/admin/dashboard?view=unpaid` | Kartītes ar trim pogām katrā. | Rinda; pieskaroties atveras atgādinājums. | Kopēt saiti, Stripe, Paslēpt: rindas lapā. | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 2
```

### 3. PRO pasūtījuma lapa

- Lielākā paka, sadala četros PR.
- 3a: pārskats, apakšējā josla, «Vairāk».
- 3b: sūtīšana, PDF, atmaksa.
- 3c: avotu bloki.
- 3d: komentāri, kopsavilkumi, Copilot, FLASH MAX.
- Tikai izskats: saglabāšana, aprēķini un PDF neskarti.
- Beigās dzēš: app/admin/mobile/order-*.css; admin-pro-order-theme.css.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Pasūtījums<br>`/admin/orders/[sessionId]` | 76 vadīklas, 3080 px garš.<br>Trīs sūtīšanas ieejas, divas līdzīgas navigācijas.<br>Avotu bloki trijos izskatos, daži ar biezu krāsainu malu. | Viena poga «Sūtīt», tajā kanāls un saturs.<br>Avots ir rinda; atver to no apakšas.<br>Klienta PDF un PDF dizains nemainās. | Kopsavilkums, Avoti, Bojājumi, Foto čipi: segmenti un rindas.<br>Dīlera panelis (signāli, pārbaude, atmaksa): Sūtīt, Dīlera dati un Maksājums.<br>FLASH MAX, Copilot, frāzes, maksas avoti: «···». | L |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 3
```

### 4. Pārbaudes

- Ātrā pārbaude: viena lapa telefonam un datoram divu vietā.
- Dīlera dati: viena lapa PRO un IRISS.
- Ātrais vērtējums: viens teksts, viena sūtīšana.
- Beigās dzēš: Otrā ātrās pārbaudes lapa pēc apvienošanas.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Ātrā pārbaude<br>`/admin/vin-scan (forma)` | Telefonā un datorā divas dažādas lapas ar dažādām funkcijām.<br>Trīs nosaukumi vienai lapai. | Viena forma visur: divi lauki un poga.<br>Ārvalstu numuri un maksas avoti arī telefonā. | Segments «Tikai VIN»: viens lauks saprot gan VIN, gan numuru.<br>Dīlera datu segments: atsevišķa lapa. | L |
| Pārbaudes rezultāts<br>`/admin/vin-scan (rezultāts)` | Rezultāts sākas pēc 950 px formas.<br>49 ierakstītas krāsas, sarkans «Nav datu». | Rezultāts ir atsevišķa lapa ar auto virsrakstā.<br>«Nav datu» gaiši pelēks, nevis sarkans. | Kopēt, Kopēt tekstu, JSON, Skenēt no jauna: «···».<br>Avotu stāvoklis: «Bez datiem un kļūdas». | L |
| Dīlera dati<br>`/admin/dilera-dati (pāradresē)`<br>`/admin/vin-scan (Dīlera dati)` | Tā pati lapa PRO un IRISS zonā izskatās atšķirīgi. | Viena lapa abām zonām. | Saglabātās pārbaudes un filtri: poga augšā.<br>RAW, LV, Autoparks, Dzēst: «PDF un sūtīšana». | M |
| Izsoļu arhīvs<br>`/admin/izsolu-arhivs` | 30 px pogas, dzēšana blakus meklēšanai. | Meklēšana augšā, rezultāts no apakšas. | Masveida nolasīšana: «···».<br>Dzēst VIN: VIN lapas beigās. | M |
| Ātrie vērtējumi<br>`/admin/atras-vertesanas` | Virsraksts ir vietnes adrese, nevis auto. | Auto, viena svarīgākā piezīme, laiks. | Noraidīt: vērtējuma lapā un velkot rindu pa kreisi. | S |
| Vērtējums<br>`/admin/atras-vertesanas/[id]` | Vismazāk pārnestā lapa: 49 ierakstītas krāsas, piecu krāsu pogu josla.<br>Divi redaktori vienai vēstulei. | Viens teksts, viena sūtīšana ar priekšskatu.<br>Apakšā trīs pogas, viena aizpildīta. | Noraidīt un Pabeigts: Statuss.<br>Eksportēt, pārvērst, blakus vērtējumi: «···».<br>Komentārs un Vēstule klientam: apvienoti «Teksts». | L |
| Dīlera dati (IRISS)<br>`/admin/iriss/dilera-dati` | 123 ierakstītas krāsas; filtri redzami arī tukšam sarakstam. | Avoti ar slēdžiem un cenu; galvenā poga rāda summu. | Saglabātās pārbaudes, filtri, CSV: poga augšā.<br>PDF, RAW, LV, Autoparks, e-pasts: «PDF un sūtīšana». | M |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 4
```

### 5. PRO pārvaldība

- 5a: partneri, pieteikumi, B2B statistika, rēķini, konsultācijas.
- 5b: izmaksas (PRO un IRISS), statistika, teksti, blogs, agregāti, demo dīleri.
- Beigās dzēš: admin-costs-theme.css.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Konsultācijas<br>`/admin/konsultacijas` | Pasūtījumu saraksta kopija, «+» veido pasūtījumu. | Klienta vārds un meklētais auto.<br>Noņemtā «+» funkcija ir Pasūtījumos. | Eksports, saites, jauns pasūtījums: Pasūtījumi. | S |
| Konsultācija<br>`/admin/konsultacijas/[sessionId]` | Astoņi soļi pa 23 px, nogriezti nosaukumi, sticky josla. | Soļu vietā rindas ar statusu. | Klients, Nr. 1-6, Kopsavilkums: rindas.<br>Rēķins: Maksājums. | M |
| Partneri<br>`/admin/partneri` | Saraksts sākas 880 px no augšas, zem formas.<br>Oranžas pogas ar «B2B» žetonu. | Vispirms saraksts. | Ielūgums un jauns konts: «+».<br>Cilnes Pieteikumi un B2B statistika: rindas augšā. | M |
| Partneris<br>`/admin/partneri/[id]` | 3745 px bez navigācijas, piecas atšķirīgas kartītes. | Pārskats vienā ekrānā; katra daļa savā lapā no apakšas. | Visas formas: rindas ar tādu pašu nosaukumu. | M |
| Pieteikumi<br>`/admin/partneri/pieteikumi` | «Noraidīt» 24 px blakus «Apstiprināt» 44 px. | Rinda un pieteikuma lapa. | Kontakti un lēmums: pieteikuma lapā. | S |
| B2B statistika<br>`/admin/partneri/statistika` | Sešu aiļu tabula bez stila. | Rindas pa mēnešiem un viens grafiks. | - | S |
| Rēķini<br>`/admin/commission-invoice` | Poga uzreiz piešķir numuru. | Numuru piešķir, saglabājot. | Izveidot jaunu rēķinu: «+». | S |
| Rēķins<br>`/admin/commission-invoice/[invoiceId]` | Divi virsraksti, datums kā brīvs teksts. | Viens virsraksts, datuma izvēle, «96,09 €». | Piegādātāja astoņi lauki: lapa no apakšas. | S |
| Izmaksas<br>`/admin/izmaksas` | Savs krāsu fails; katrs avots 143 px. | Rinda ar summu; labo, pieskaroties. | Labot: rindas lapā. | S |
| Statistika<br>`/admin/statistika` | Septiņas kartītes ar četriem dažādiem periodu slēdžiem. | Viens periods visai lapai, skaitļi augšā, sīkāk pa rindām. | Katra kartīte: rinda «Sīkāk».<br>Izdevumu ievade: Reklāmas. | M |
| Pretrunu statistika<br>`/admin/pretrunu-statistika` | Septiņu aiļu tabula. | Rinda ar procentu; piemēri lapā. | Avoti, piemēri, ieteikums: noteikuma lapā. | S |
| Teksti<br>`/admin/teksti (saraksts)` | 55 ierakstītas krāsas; redaktors zem 27 šabloniem. | Izvēle atver redaktoru savā lapā. | - | M |
| Teksta labošana<br>`/admin/teksti (redaktors)` | Noklusējums dzēsa tekstu bez jautājuma. | Apstiprinājums pirms aizstāšanas. | Versijas un noklusējums: «···». | M |
| Blogs<br>`/admin/blogs` | Datums 2026-09-13, nosaukums nogriezts. | Pilns nosaukums, latviešu datums. | Kategorija un adrese: ieraksta lapā. | S |
| Bloga ieraksts<br>`/admin/blogs/[slug]` | Vecais stils, maza saite «← Visi ieraksti». | Saturs kā rindu saraksts; bloks atveras no apakšas. | Adrese, datums, birkas, attēls: Iestatījumi.<br>↑ ↓ Dzēst: bloka lapā. | M |
| Agregāti<br>`/admin/agregatu-zinasanas` | Divas dažādas versijas atkarībā no iestatījuma, angļu vārdi pogās. | Viens izskats abām versijām, latviešu nosaukumi. | Apstiprināt, Labot, Noraidīt: ieraksta lapā.<br>Backfill un promote: «···». | M |
| Demo dīleri<br>`/admin/b2b-demo` | Divas formas pirms saraksta; lauks «Slugs». | Vispirms saraksts; «Adrese saitē». | Jauns dīleris: «+». Pievienot īpašnieku: dīlera lapā. | S |
| Izmaksas (IRISS)<br>`/admin/iriss/izmaksas` | Kopīga lapa ar PRO, savs stila fails. | Viens saraksts; labošana, pieskaroties rindai. | Labot: rindas lapā. | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 5
```

### 6. Loģistika

- Kravas, Karte, Vietas; auto kabinets; iestatījumi.
- Kartes loģika un maršruti neskarti.
- Beigās dzēš: iriss-logistika.css.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Loģistika<br>`/admin/iriss/logistika` | Atsevišķa stila fails ap 2000 rindām un savi krāsu mainīgie.<br>Karte, kravas un auto logs visi viens zem otra.<br>Kravas rindā līdz deviņām vadīklām. | Trīs segmenti: Kravas, Karte, Vietas.<br>Rindā tikai auto, vieta, gatavība un kārta.<br>Pievienošana aiz «+». | Kārtot, Atzīmēt, Uz, bultas ↑ ↓, Pārdēvēt, Dzēst: «Kārtot un atzīmēt».<br>Solis un kravas maiņa: auto kabinetā.<br>Drukāt, Nosaukumi, Abām pusēm, Pilnekrāns: segments Karte.<br>Iestatījumi un Arhīvs: filtra poga. | L |
| Auto loģistikā<br>`/admin/iriss/logistika (auto kabinets)` | Kartes logs un kabinets ir divi dažādi ekrāni ar līdzīgām pogām. | Viena auto lapa.<br>Dokumenti trīs rindās ar skaitu. | Kopēt visu, WhatsApp, saites, Izņemts, Pamodināt: «···».<br>Kartes loga dati (adrese, laiks): sadaļa Savākšana. | M |
| Savākšanas vieta<br>`/admin/iriss/logistika (Vietas)` | Saraksts un detaļa vienā garā lapā. | Atsevišķa lapa ar atpakaļ. | - | S |
| Loģistikas iestatījumi<br>`/admin/iriss/logistika (Iestatījumi)` | Garas formas ar visiem laukiem uzreiz. | Rindas; forma atveras no apakšas. | Avota un šablona lauki: lapa no apakšas. | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 6
```

### 7. Autoparks

- Saraksts un auto lapa ar četrām cilnēm.
- Serviss, dokumenti, skeneris.
- A4 cenu lapas un servisa lapas druka neskarta.
- Beigās dzēš: autoparks-v2.css (paliek tikai A4 drukas daļa).

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Autoparks<br>`/admin/iriss/autoparks-v2`<br>`/admin/iriss/autoparks (pāradresē)` | Savs 5300 rindu stila fails un savi mainīgie.<br>Virs saraksta divas filtru joslas, statusa kvadrāti un kārtošana. | Viena čipu rinda pēc statusa; saraksts jau grupēts.<br>Brīdinājums par CSDD tikai tad, ja dati novecojuši. | Īpašnieks, Arhīvs, Tirdzniecībā, kārtošana: kārtošanas poga.<br>Kopēt VIN: auto lapā aiz «···». | L |
| Auto<br>`/admin/iriss/autoparks-v2/[id] (Pamatdati)` | Līdz sešām cilnēm, garie nosaukumi neietilpst.<br>Statuss, foto un numurs krāsainos žetonos. | Četras cilnes: Dati, Dokumenti, Serviss, Cena.<br>Visi lauki vienā rindu stilā; labo uz vietas. | Vēsture un Ceļā: «···» un Saistītie ieraksti.<br>Galvenā bilde, Dīlera dati, Kopēt VIN, Dzēst, Izveidot piedāvājumu: «···». | L |
| Auto dokumenti<br>`/admin/iriss/autoparks-v2/[id] (Dokumenti)` | Sīktēli ar zīmuli un miskasti katrā. | Rindas pa grupām; trūkstošais pašā augšā. | Pārdēvēt, mainīt tipu, Dzēst, Lejupielādēt: dokumenta lapā. | M |
| Auto serviss<br>`/admin/iriss/autoparks-v2/[id] (Serviss)` | Trīs numurēti bloki ar atšķirīgām pogām. | Vispirms darbi, tad dokumenti.<br>Bez interneta: rinda «Gaida augšupielādi 2» lapas augšā. | Kamera, Galerija, Izdarīts, Dzēst: problēmas lapā. | M |
| Dokumenta skenēšana<br>`/admin/iriss/autoparks-v2/[id] (skeneris)` | Melns pilnekrāna skats ar savām pogām. | Kameras kadrs tajā pašā sistēmā. | Telefona kamera un Fails: «Izvēlēties failu». | S |
| Auto cenu lapa<br>`/admin/iriss/autoparks-v2/[id] (Cenu lapa)` | 21 rinda ar pogām Slēpt un Rādīt, viss vienā garumā. | Četras rindas; saraksti atveras no apakšas.<br>Slēdži pogu Slēpt un Rādīt vietā. | Aprīkojums, Dati lapai, Drošības sistēmas: lapas no apakšas. | M |
| Auto ceļā<br>`/admin/iriss/autoparks-v2/[id] (Ceļā)` | Poga «Atvests → Gaida sagatavošanu», lai gan statusu citur sauc «Noliktavā». | Viens nosaukums: Noliktavā. | - | S |
| Auto vēsture<br>`/admin/iriss/autoparks-v2/[id] (Vēsture)` | Cilne rindas galā. | Rindas pa dienām. | Atveras no «···». | S |
| Ceļā bez Loģistikas<br>`/admin/iriss/autoparks-v2/cela-bez-logistikas` | Tabula ar pogu katrā rindā. | Izvēle ar ķeksi, viena poga. | Viena auto pārcelšana: atzīmē un spied pogu. | S |
| Cenu lapas druka<br>`/admin/iriss/autoparks-v2/[id]/cenu-lapa` | Drukas poga citā stilā. | Tikai poga un atpakaļ. A4 lapa paliek, kāda ir.<br>Pārdotam auto pogas vietā: «Auto pārdots». | - | S |
| Servisa lapas druka<br>`/admin/iriss/autoparks-v2/[id]/servisa-lapa` | Drukas poga citā stilā. | Tikai poga un atpakaļ. Drukas lapa paliek. | - | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 7
```

### 8. IRISS pasūtījumi un piedāvājumi

- 8a: Sākums, Vairāk, pasūtījumu saraksts.
- 8b: pasūtījums, tāme, jauns pasūtījums.
- 8c: piedāvājumi. Klienta skats un PDF neskarti.
- Beigās dzēš: admin-iriss-theme.css; app/admin/mobile/*.css atlikums.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Sākums<br>`/admin/iriss` | Gredzeni, karte un ikonu režģis ar logrīkiem trijos izmēros. | Tāds pats sākums kā PRO: darbi un sadaļas. | Pavadzīmju gredzeni: Pavadzīmes; sākumā tikai tas, kas beidzas.<br>Režģa kārtošana un logrīki: «Pielāgot sākumu». | M |
| Vairāk<br>`IRISS izvēlne «Vairāk»` | Viens garš saraksts bez grupām; atskaite paslēpta. | Trīs grupas; Mēneša atskaite atkal redzama. | - | S |
| Meklēt<br>`Meklēšanas logs (PRO un IRISS)` | Tas pats logs. | Tā pati lapa abās zonās. | - | S |
| IRISS pasūtījumi<br>`/admin/iriss/pasutijumi` | Kartītē ap 12 vadīklām, statusa žetons krāsains. | Rinda: auto, klients, budžets, jaunumi.<br>Grupas pēc statusa. Eksports arī telefonā. | Zvanīt, WhatsApp, E-pasts, Kritēriji, statuss, Meklē: pasūtījuma lapā.<br>Piespraust, Dzēst: velkot rindu un pasūtījuma «···». | L |
| IRISS pasūtījums<br>`/admin/iriss/pasutijumi/[id]` | Sešas numurētas kartītes, katra ar desmitiem čipu un savu saglabāšanu.<br>Trīs stilu sistēmas vienā lapā. | Pārskatā tikai vērtības; labo lapā no apakšas.<br>Četri segmenti, apakšā četras darbības. | Kartītes 1-6: grupas «Ko meklē» un «Klients».<br>Piedāvājumu cilne: rinda Pārskatā un poga «Piedāvāt».<br>Tāme: atsevišķa lapa.<br>Dokumenti: segments Faili. | L |
| Jauns IRISS pasūtījums<br>`/admin/iriss/pasutijumi/new` | Visas sešas kartītes uzreiz. | Seši lauki, pārējais pēc vajadzības. | Pārējie lauki: «Var aizpildīt vēlāk». | M |
| Izmaksu tāme<br>`/admin/iriss/pasutijumi/[id] (tāme)` | Sadaļa pasūtījuma lapas vidū. | Sava lapa, kopsumma augšā. | Pasūtījuma lapā paliek rinda ar summu. | M |
| Piedāvājumi<br>`/admin/iriss/piedavajumi` | Savs CSS fails; dažādas pogas katram statusam. | Rinda ar foto, cenu un statusu. Darbība piedāvājuma lapā. | Kopēt saiti, Turpināt, Dzēst, Izveidot pasūtījumu: piedāvājuma lapā (arī noraidītam). | M |
| Piedāvājums<br>`/admin/iriss/piedavajumi/[id]` | Viena gara lapa bez apakšējās joslas, savs CSS. | Pārskats ar rindām; sadaļa atveras no apakšas.<br>«Sūtīt» pasaka, kā vēl trūkst. | Slēdži «rādīt klientam»: katras sadaļas lapā.<br>Statusa pogas: rinda Statuss.<br>Dzēst, bāze, Autoparks: «···». | L |
| Jauns piedāvājums<br>`/admin/iriss/piedavajumi/jauns` | Cilnes un klienta bloks citā stilā. | Tie paši četri avoti, viena poga. | - | S |
| Klienta skats<br>`/admin/iriss/piedavajumi/[id]/skats` | Priekšskatījuma josla citā stilā. | Tikai galvene ar atpakaļ. | - | S |
| Piedāvājuma druka<br>`/admin/iriss/piedavajumi/[id]/pdf` | Druka ar savu pogu. | Kopīgā poga; lapa nemainās. | - | S |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 8
```

### 9. IRISS meklēšana un palīglapas

- Sludinājumi, radars, atskaite.
- Iestatījumi, lietotāji, darbinieka sākums.
- Pieslēgšanās un uzaicinājums.
- Beigās dzēš: iriss-tokens.css; iriss-slud.css; admin-ios-theme.css; admin-mobile.css.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
| Pieslēgšanās<br>`/admin/login` | Nav tumšā režīma, sava krāsu palete. | Tie paši lauki, arī tumšā režīmā. «Rādīt paroli». | - | S |
| Sludinājumi<br>`/admin/iriss/sludinajumi` | Lielas kartītes, ap 15 vadīklām katrā.<br>Trīs navigācijas joslas pirms pirmā auto. | Rinda ar foto un cenu, grupēta pa klientiem. | Favorīts, paslēpt, kopēt, radars, piezīme: sludinājuma lapā. | L |
| Sludinājums<br>`/admin/iriss/sludinajumi?listing=` | Atvilktne ar aprēķinu, slīdni un pogām vienā. | Sava lapa; aprēķins no apakšas. | Pārējās darbības: «···». | M |
| Radars<br>`/admin/iriss/scan` | Pogas katrā atradumā un vilkšana. | Rindas; vilkšana paliek. | Saglabāt, Neder, Atvērt: atraduma lapā. | M |
| Radara ieraksts<br>`/admin/iriss/scan/[id]`<br>`/admin/iriss/scan/new` | Čipu rindas un atvilktne saitēm. | Lauki rindās; saite atveras no apakšas. | Kopīgot, Piespraust, Dzēst: «···». | M |
| Mēneša atskaite<br>`/admin/iriss/atskaite` | Astoņas flīzes, paslēpta no izvēlnes. | Seši skaitļi un rindas; atkal izvēlnē. | CSV, laboti piedāvājumi, PDF skaits: «···». | S |
| Iestatījumi<br>`/admin/iriss/iestatijumi` | Seši bloki ar «i» pogām un atšķirīgām kartītēm. | Viens rindu saraksts. | Limiti un Maps: lapas no apakšas.<br>Nesaglabāto izmaiņu brīdinājums paliek. | M |
| Lietotāji un pieeja<br>`/admin/iriss/iestatijumi/lietotaji` | Tabula un logs ar 15 izvēles rūtiņām. | Saraksts, personas lapa ar slēdžiem. | Paroles, sesiju un pieejas darbības: personas lapā. | M |
| Uzaicinājums<br>`/admin/uzaicinajums/[token]` | Sava lapa ar ierakstītām krāsām. | Tie paši lauki un poga. | - | S |
| Darbinieka sākums<br>`/admin/iriss (darbinieks)` | Cita apakšējā josla nekā administratoram; «Piedāvājumi» telefonā nav. | Tā pati josla: Sākums, Vairāk, Meklēt.<br>Piedāvājumi redzami arī telefonā. | Iziet: Sākums un Vairāk. | M |

```bash
node docs/maketi/admin-ios-2/avots/vecais-stils.mjs 9
```

Pārbaudes meklētais paraugs:

```text
amx-|admin-m-|ap2-|costs-|iriss-log-|pdv|--(amx|am|iriss|color-provin|color-apple|slud|costs)-|\[#[0-9a-fA-F]{3,8}\]|(bg|text|border|ring)-(slate|gray|zinc|amber|yellow|red|emerald|green|sky|blue|orange)-[0-9]|border-l-(\[|[2-9])|[" ]sticky[ "]
```

## Maršruts -> makets

| Maršruts | Makets |
| --- | --- |
| `/admin/agregatu-zinasanas` | [Agregāti](maketi/admin-ios-2/pro.html#pro-agregati) |
| `/admin/atras-vertesanas/[id]` | [Vērtējums](maketi/admin-ios-2/pro.html#pro-atrais) |
| `/admin/atras-vertesanas` | [Ātrie vērtējumi](maketi/admin-ios-2/pro.html#pro-atrie) |
| `/admin/b2b-demo` | [Demo dīleri](maketi/admin-ios-2/pro.html#pro-demo) |
| `/admin/blogs/[slug]` | [Bloga ieraksts](maketi/admin-ios-2/pro.html#pro-blogs-ieraksts) |
| `/admin/blogs` | [Blogs](maketi/admin-ios-2/pro.html#pro-blogs) |
| `/admin/commission-invoice/[invoiceId]` | [Rēķins](maketi/admin-ios-2/pro.html#pro-rekins) |
| `/admin/commission-invoice` | [Rēķini](maketi/admin-ios-2/pro.html#pro-rekini) |
| `/admin/dashboard` | [Pasūtījumi](maketi/admin-ios-2/pro.html#pro-pasutijumi), [Neapmaksātie](maketi/admin-ios-2/pro.html#pro-neapmaksatie) |
| `/admin/dilera-dati` | [Dīlera dati](maketi/admin-ios-2/pro.html#pro-dilera) |
| `/admin/izmaksas` | [Izmaksas](maketi/admin-ios-2/pro.html#pro-izmaksas) |
| `/admin/izsolu-arhivs` | [Izsoļu arhīvs](maketi/admin-ios-2/pro.html#pro-arhivs) |
| `/admin/konsultacijas/[sessionId]` | [Konsultācija](maketi/admin-ios-2/pro.html#pro-konsultacija) |
| `/admin/konsultacijas` | [Konsultācijas](maketi/admin-ios-2/pro.html#pro-konsultacijas) |
| `/admin/kopsavilkums` | [Rīta kopsavilkums](maketi/admin-ios-2/pro.html#pro-kopsavilkums) |
| `/admin/orders/[sessionId]/not-found` | [Nav atrasts](maketi/admin-ios-2/pro.html#pro-nav-atrasts) |
| `/admin/orders/[sessionId]` | [Pasūtījums](maketi/admin-ios-2/pro.html#pro-pasutijums) |
| `/admin/partneri/[id]` | [Partneris](maketi/admin-ios-2/pro.html#pro-partneris) |
| `/admin/partneri` | [Partneri](maketi/admin-ios-2/pro.html#pro-partneri) |
| `/admin/partneri/pieteikumi` | [Pieteikumi](maketi/admin-ios-2/pro.html#pro-pieteikumi) |
| `/admin/partneri/statistika` | [B2B statistika](maketi/admin-ios-2/pro.html#pro-b2b-stat) |
| `/admin/pretrunu-statistika` | [Pretrunu statistika](maketi/admin-ios-2/pro.html#pro-pretrunas) |
| `/admin/pro` | [Sākums](maketi/admin-ios-2/pro.html#pro-sakums) |
| `/admin/statistika` | [Statistika](maketi/admin-ios-2/pro.html#pro-statistika) |
| `/admin/teksti` | [Teksti](maketi/admin-ios-2/pro.html#pro-teksti), [Teksta labošana](maketi/admin-ios-2/pro.html#pro-teksts) |
| `/admin/vin-scan` | [Ātrā pārbaude](maketi/admin-ios-2/pro.html#pro-parbaude), [Pārbaudes rezultāts](maketi/admin-ios-2/pro.html#pro-parbaude-rez), [Dīlera dati](maketi/admin-ios-2/pro.html#pro-dilera) |
| `/admin/[...nav]` | [Nav atrasts](maketi/admin-ios-2/pro.html#pro-nav-atrasts) |
| `/admin/iriss/atskaite` | [Mēneša atskaite](maketi/admin-ios-2/iriss.html#ir-atskaite) |
| `/admin/iriss/autoparks-v2/[id]/cenu-lapa` | [Cenu lapas druka](maketi/admin-ios-2/iriss.html#ir-cenu-lapa) |
| `/admin/iriss/autoparks-v2/[id]` | [Auto](maketi/admin-ios-2/iriss.html#ir-auto), [Auto dokumenti](maketi/admin-ios-2/iriss.html#ir-auto-dokumenti), [Auto serviss](maketi/admin-ios-2/iriss.html#ir-auto-serviss), [Dokumenta skenēšana](maketi/admin-ios-2/iriss.html#ir-skeneris), [Auto cenu lapa](maketi/admin-ios-2/iriss.html#ir-auto-cena), [Auto ceļā](maketi/admin-ios-2/iriss.html#ir-auto-cela), [Auto vēsture](maketi/admin-ios-2/iriss.html#ir-auto-vesture) |
| `/admin/iriss/autoparks-v2/[id]/servisa-lapa` | [Servisa lapas druka](maketi/admin-ios-2/iriss.html#ir-servisa-lapa) |
| `/admin/iriss/autoparks-v2/cela-bez-logistikas` | [Ceļā bez Loģistikas](maketi/admin-ios-2/iriss.html#ir-cela-bez) |
| `/admin/iriss/autoparks-v2` | [Autoparks](maketi/admin-ios-2/iriss.html#ir-autoparks) |
| `/admin/iriss/autoparks` | [Autoparks](maketi/admin-ios-2/iriss.html#ir-autoparks) |
| `/admin/iriss/dilera-dati` | [Dīlera dati (IRISS)](maketi/admin-ios-2/iriss.html#ir-dilera-dati) |
| `/admin/iriss/iestatijumi/lietotaji` | [Lietotāji un pieeja](maketi/admin-ios-2/iriss.html#ir-lietotaji) |
| `/admin/iriss/iestatijumi` | [Iestatījumi](maketi/admin-ios-2/iriss.html#ir-iestatijumi) |
| `/admin/iriss/izmaksas` | [Izmaksas (IRISS)](maketi/admin-ios-2/iriss.html#ir-izmaksas) |
| `/admin/iriss/loading` | [Ielāde un kļūda](maketi/admin-ios-2/pro.html#pro-ielade) |
| `/admin/iriss/logistika` | [Loģistika](maketi/admin-ios-2/iriss.html#ir-logistika), [Auto loģistikā](maketi/admin-ios-2/iriss.html#ir-log-kabinets), [Savākšanas vieta](maketi/admin-ios-2/iriss.html#ir-log-vieta), [Loģistikas iestatījumi](maketi/admin-ios-2/iriss.html#ir-log-iestatijumi) |
| `/admin/iriss` | [Sākums](maketi/admin-ios-2/iriss.html#ir-sakums), [Darbinieka sākums](maketi/admin-ios-2/iriss.html#ir-darbinieks) |
| `/admin/iriss/pasutijumi/[id]` | [IRISS pasūtījums](maketi/admin-ios-2/iriss.html#ir-pasutijums), [Izmaksu tāme](maketi/admin-ios-2/iriss.html#ir-tame) |
| `/admin/iriss/pasutijumi/new` | [Jauns IRISS pasūtījums](maketi/admin-ios-2/iriss.html#ir-pasutijums-jauns) |
| `/admin/iriss/pasutijumi` | [IRISS pasūtījumi](maketi/admin-ios-2/iriss.html#ir-pasutijumi) |
| `/admin/iriss/pavadzimes` | [Pavadzīmes](maketi/admin-ios-2/iriss.html#ir-pavadzimes), [Jauna pavadzīme](maketi/admin-ios-2/iriss.html#ir-pavadzime-jauna), [Pavadzīmju kalendārs](maketi/admin-ios-2/iriss.html#ir-pav-kalendars), [Pavadzīmju arhīvs](maketi/admin-ios-2/iriss.html#ir-pav-arhivs), [OCTA un apliecības](maketi/admin-ios-2/iriss.html#ir-pav-octa), [Saruna par pavadzīmēm](maketi/admin-ios-2/iriss.html#ir-pav-saruna) |
| `/admin/iriss/piedavajumi/[id]` | [Piedāvājums](maketi/admin-ios-2/iriss.html#ir-piedavajums) |
| `/admin/iriss/piedavajumi/[id]/pdf` | [Piedāvājuma druka](maketi/admin-ios-2/iriss.html#ir-piedavajums-pdf) |
| `/admin/iriss/piedavajumi/[id]/skats` | [Klienta skats](maketi/admin-ios-2/iriss.html#ir-piedavajums-skats) |
| `/admin/iriss/piedavajumi/jauns` | [Jauns piedāvājums](maketi/admin-ios-2/iriss.html#ir-piedavajums-jauns) |
| `/admin/iriss/piedavajumi` | [Piedāvājumi](maketi/admin-ios-2/iriss.html#ir-piedavajumi) |
| `/admin/iriss/scan/[id]` | [Radara ieraksts](maketi/admin-ios-2/iriss.html#ir-radars-ieraksts) |
| `/admin/iriss/scan/new` | [Radara ieraksts](maketi/admin-ios-2/iriss.html#ir-radars-ieraksts) |
| `/admin/iriss/scan` | [Radars](maketi/admin-ios-2/iriss.html#ir-radars) |
| `/admin/iriss/sludinajumi` | [Sludinājumi](maketi/admin-ios-2/iriss.html#ir-sludinajumi), [Sludinājums](maketi/admin-ios-2/iriss.html#ir-sludinajums) |
| `/admin/loading` | [Ielāde un kļūda](maketi/admin-ios-2/pro.html#pro-ielade) |
| `/admin/login` | [Pieslēgšanās](maketi/admin-ios-2/pro.html#pro-pieslegties) |
| `/admin/not-found` | [Nav atrasts](maketi/admin-ios-2/pro.html#pro-nav-atrasts) |
| `/admin` | [Pasūtījumi](maketi/admin-ios-2/pro.html#pro-pasutijumi) |
| `/admin/uzaicinajums/[token]` | [Uzaicinājums](maketi/admin-ios-2/iriss.html#ir-uzaicinajums) |

## Lēmumi Nilam

1. Vai šis izskats der visām lapām? Ja jā, sāk ar 1. paku.
2. Galvenā poga visur melna (tumšajā balta), zilās vairs nav. Der?
3. Pasūtījumu saraksts PRO grupās Kavē, Šodien, Vēlāk. Der?
4. IRISS sākums tāds pats kā PRO: darbi un sadaļas. Gredzeni paliek Pavadzīmēs, logrīki aiz «Pielāgot sākumu». Der?

## Nav pārbaudīts

- Īsts iPhone un Safari: maketi skatīti Chromium.
- Maketi rāda katras funkcijas vietu, nevis katru lauku. Garākajās formās (avotu bloki, Copilot, FLASH MAX, atmaksa, karte) daļa darbību maketā tikai paziņo, kas notiktu.
- Vecā stila vietas skaitītas pēc teksta parauga; tas ir apjoma mērs, nevis precīzs darba saraksts.
- Kas telefonā tagad ir paslēpts ar CSS, noteikts, lasot kodu. Pirms katras pakas pārbauda dzīvajā lapā.
