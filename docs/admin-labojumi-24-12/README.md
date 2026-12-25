# Admina labojumi pēc Nila telefona apskates (24.12)

Zars `fix/admins-kopa-labojumi`, bāze `feat/admins-kopa` (PR #1949). Visi dati attēlos ir izdomāti (e2e serveris, viltotie pakalpojumi).

## 1. «PDF apstiprinājumi» izņemti

Bloks (Negadījumi · nav, Nobraukuma info · nav, Nobraukuma līkne · korekta) izņemts no visām vietām, telefonā un datorā:
CSDD, Dīlera dati (auto-records), AutoDNA, CarVertical. Komponents `AdminSourcePdfChecklist.tsx` dzēsts.

Veciem pasūtījumiem saglabātās vērtības paliek datos un PDF tās drukā kā līdz šim (`mergePdfChecklistAndComments` nav mainīts).

### Automātika: atrasta klusa atzīmēšana

`lib/admin-prepare-draft.ts` («Sagatavot melnrakstu» / FLASH MAX ar piegādātāja PDF) apvienoja `suggestedPdfChecklist` ar bloka atzīmēm:

| Ko PDF imports atrada | Ko automātika atzīmēja | Ko klients redzētu PDF «Komentāros» |
| --- | --- | --- |
| Nobraukuma rindas | `mileageHistory`, `mileageLine` | «Informācija par nobraukuma vēsturi - nav», «Nobraukuma līkne - korekta» |
| Negadījumus | `incidents` | «Ieraksti par negadījumiem - nav» |

Tas ir otrādi: atrasti negadījumi -> PDF raksta «negadījumu nav». Līdz šim admins to redzēja un varēja noņemt; bez bloka to vairs nevarētu.

- **A (ieviests):** automātika jaunas atzīmes vairs neieliek; jau saglabātās (veci pasūtījumi) paliek. PDF izvades kods nav mainīts. Tests: `lib/admin-prepare-draft.test.ts`.
- B: atzīmes ielikt, bet blokā rādīt vienu rindu «PDF apstiprinājumi: N · Noņemt». Nav ieteicams: atzīmju nozīme ir apgriezta.

Arī CSDD Copilot (`lib/admin-copilot-csdd.ts`) vairs nepārņem atzīmes no ienākošajiem datiem (tikai esošās). Pārējie parsētāji
(`auto-records-pdf-parse`, `vendor-pdf-local-parse`, AI izvilkums) ieteikumu joprojām aprēķina, bet to neviens vairs nelieto.

## 2. Izņemtie paskaidrojumu un statistikas teksti

| Teksts | Kur bija | Kāpēc izņemts | Kur tagad |
| --- | --- | --- | --- |
| «Dīlera dati: OneAuto vidēja (Toyota 5/9) · auto-records nav zināms · CheckThisReg nav zināms» | Dīlera datu josla (telefonā avota lapa, datorā bloks), telefona «Dīlera atskaite» | Prognoze, nemaina darbību; nākamais avots pēc «datu nav» jau ir izcelta CheckThisReg poga | Nekur (prognoze paliek Ātrās pārbaudes «Dīlera datu iespēja» un VIN SCAN) |
| «Pieredze: Šim ražotājam apkopju ieraksti ir bieži, bet ne vienmēr.» | Dīlera datu josla (abi) | Paskaidrojums | Dīlera datu pārbaudes lapā (pirms pirkuma) paliek |
| «Toyota: 10 VIN, ar datiem 6 (60%) ...» | Dīlera datu josla (abi), Dīlera datu pārbaude telefonā | Sīka statistika | Dīlera datu pārbaude datorā (lēmums, vai pirkt OneAuto). Statistikas lapā šīs bāzes nav |
| «Nav nosūtīts» | Dīlera datu josla (abi), telefona «Dīlera atskaite» statusa kartīte, «Izsoļu arhīvs (PDF)» | Nekas nav noticis | Rāda tikai, ja IR nosūtīts («Nosūtīts klientam: ...») |
| «Izsoļu ierakstu nav» zilā rāmī + pogas | «Izsoļu arhīvs (PDF)» | Nav ko sūtīt | Viena rinda «Izsoļu arhīvs (PDF) · izsoļu ierakstu nav» |
| «Velc attēlus šeit» | Fotogrāfijas (PDF), telefonā | Telefonā nevelk | Datorā paliek |
| Krāsainais pārklājuma žetons un brīdinājumi (zaļš / dzeltens / sarkans) | Dīlera dati, sūtīšanas logs | Bez krāsaina teksta | Tie paši teksti, neitrāli |

Paliek: «Pārklājums: vidējs - Toyota», kļūdas un brīdinājumi (piem. «marka nav pieejama»), CheckThisReg uzdevums, ielases statuss, nosūtīšanas fakts.

## 3. Redzamās kļūdas

| Kļūda | Cēlonis | Labojums |
| --- | --- | --- |
| «Sūtīt klientam» melns uz melna (gaišajā), balts uz balta (tumšajā) - dīlera datos un «Izsoļu arhīvs (PDF)» | `legacy.css`: vispārīgajai pogu kārtulai specifiskums 0,4,1, galvenajai 0,4,0, abām `!important` -> teksts ņēma vispārīgo `--ios-tx` | Galvenās pogas kārtulai dubults `[data-ios-on]`. Attiecas uz visām apakšlapu galvenajām pogām (`bg-[#1d1d1f]`, `bg-slate-900`, akcenta, `amx-btn--primary`) visos stāvokļos; izslēgtā ir tā pati krāsa ar 45 % necaurredzamību. e2e pārbauda abos režīmos |
| Dīlera pogas četrās nejaušās rindās | Visas pogas vienā `flex-wrap` | 1) «Sūtīt klientam» pilnā platumā; 2) «Ģenerēt PDF ▾», «Ielasīt vēlreiz», «···»; zem «···»: klienta valoda, klienta saite, CheckThisReg, auto-records.com, atmaksa |
| Izsoļu arhīvs bez ierakstiem ar milzīgu pogu | Josla rādīta vienmēr | Viena rinda; pilnā josla, ja ir izsoles, PDF vai kaut kas jau nosūtīts |
| Tabulas: nogrieztas kolonnas, «Bojājums» otrajā rindā, viens virsraksts lielajiem burtiem, tukša rinda kā dati | Datora tabulas galvene telefona režģī; konstante `NOBRAUKUMA VĒSTURE` | Rediģējamām tabulām galvene paslēpta (nosaukums ir laukā); vietturi blāvi; tukšas rindas (ne pēdējā) nerāda; pilnīgi tukšu tabulu nerāda - tikai «+ Rinda», kas to atver un liek kursoru rindā; virsraksti parastiem burtiem |
| «Velc attēlus šeit» un «Atvērt no datora…» telefonā | Datora vilkšanas zona | Telefonā viena poga «Pievienot foto» |
| Formatēšanas josla vienmēr redzama | - | Telefonā parādās, kad raksta redaktorā |
| Peldošā apaļā poga labajā malā | Vercel rīkjosla (vercel.live), tikai testa (preview) vidē, nav PROVIN kods | **A (ieviests):** admina telefona skatos paslēpta ar CSS. B: Nils izslēdz Vercel projekta iestatījumos (Vercel Toolbar -> Preview: off) - tad nav nekur |
| «Dropbox : 0/0» lūst divās rindās | - | Neplīst |


## 4. Visu telefona skatu pārskats

Skripts `scripts/admin-ios/skati.mjs`: izdomāti dati (`scripts/admin-ios/seed.mjs`), 80 skati × 320, 390, 430 px × gaišs, tumšs. Katram mērīts: horizontāla pārplūde,
pogas zem 44 px, teksts ar zemu kontrastu pret fonu (< 2,2), nogriezti virsraksti. Rezultāts pēc visiem labojumiem (480 ekrāni) - `skati.md` (maršruts, stāvoklis, mērījumi: pārplūde 0 visur, kļūdu 0)
un `skati-390-*.webp` (kontaktlapas).

### Izņemtie teksti (4. punkts)

| Teksts | Kur | Kāpēc |
| --- | --- | --- |
| «Volkswagen 2020+ · 7 no 9» u.c. zem «Dīlera datu iespēja» | Ātrā pārbaude (rezultāts) | Sīka statistika; līmenis un «Ieteicamais nākamais avots» paliek |
| «Ievadi VIN vai numurzīmi un atzīmē OneAuto avotus...» | Dīlera datu pārbaude (PRO un IRISS), telefonā | Paskaidrojums; datorā paliek |
| «Velc PDF šeit vai klikšķini · Copilot aizpilda...» (visi avoti) | PDF augšupielāde avota lapās, telefonā | Telefonā nevelk; datorā paliek |
| «Secību maini velkot; numurs uz bildes = vieta PDF...» | Foto grupas, telefonā | Paskaidrojums |
| «Sludinājuma ekrānuzņēmums vai auto fotogrāfija. PDF failā uzreiz zem baneriem.» | Sludinājums un tirgus, telefonā | Paskaidrojums |
| «reCAPTCHA v3: CapSolver...», «reCAPTCHA v2 ar sticky proxy...», tjekbil/carinfo tehniskās piezīmes | Igaunija, Dānija, Zviedrija u.c., telefonā | Tehnisks paskaidrojums |
| «Visas reģistra darbības pa datumiem... Nonāk PDF vēstures kopsavilkumā.» | Reģistru avoti, telefonā | Paskaidrojums |
| «Pilnā PROVIN atskaite», «Tikai oficiālā dīlera dati», «Tikai ASV vēsture», «Virsraksts Business Datu atskaite» | «Ģenerēt PDF» lapa | Nosaukums jau pasaka |
| «Ūdenszīme un kājenes piezīme klienta PDF», «Tumšāks teksts papīra drukai», «Oriģinālie API dati bez tulkojuma» | «Ģenerēt PDF» lapa | Paskaidrojums |
| «LV · EN · RU · DE», «Bez cenām · sūtīšana - ...», «Servera versijas un šī pārlūka kopijas» | «Vairāk» | Paskaidrojums (stāvokļa teksti «Vispirms pievieno PDF pielikumos», «Maksas - prasa apstiprinājumu» paliek) |
| «Atskaites PDF, versija un «Izpildīts»», «E-pasts ar pielikumu failiem», «Dīlera atskaite ar ziņu klientam» | «Sūtīt» | Paskaidrojums |
| «Ar šo filtru sarakstā nekā nav.» | PRO un IRISS pasūtījumu saraksts | Virsraksts «Nav pasūtījumu» pietiek |
| «Nolasi tagad vai sagaidi ikdienas nolasīšanu.» | IRISS sludinājumi | Poga «Nolasīt tagad» ir zem tā |
| «Spied uz "Izveidot jaunu rēķinu", lai sāktu ar nākamo numuru.» | Rēķini | Poga ir virs tā |
| «Izveido pirmo ierakstu ar uzņēmuma rekvizītiem un paroli.» | Partneri | Paskaidrojums |
| «Izvēlies, no kā veidot - vēlāk visus laukus var labot»; «(... - var piesaistīt arī vēlāk)» | IRISS jauns piedāvājums | Paskaidrojums |
| «Vēl nav aizpildīti - lieto nosaukumu un saites» / «Filtrē tāpat kā pasūtījumā» | IRISS radars | Paskaidrojums |
| «pa kreisi X · pa labi ★» | IRISS radara atradumi | Paskaidrojums |

Statistikas lapa, Mēneša atskaite, Izmaksas: skaitļi paliek (tā ir to vieta).

### Salabots (4. punkts)

| Kas | Kur | Labojums |
| --- | --- | --- |
| Lielie burti sarakstā («DĪLERA DATI», «DĀNIJA», «CITI AVOTI») un virsrakstos («BOJĀJUMU VĒSTURE», «REĢISTRA HRONOLOĢIJA») | Avotu komentāri, avotu lapas | Parasti burti (`lib/admin-sentence-case.ts`), saīsinājumi paliek; datorā izskats nemainās (CSS) |
| «Kom plekt ācija» saspiests | Dīlera dati | Virsraksta poga vairs nesaņem telefona pogas stilu |
| Radara avotu tabula nogriezta labajā malā (pogas «Ģenerēt» ārpus ekrāna) | IRISS radars | Telefonā šaurākas ailes, bez minimālā platuma |
| Pogas zem 44 px (segmenti, čipi, «Labot», «Atvērt», «Ielādēt», mēneša bultas) | IRISS, Izmaksas, Iestatījumi, Tekstu šabloni, Dīlera datu pārbaude | Telefonā visām pogām min. 44 × 44 px |
| Tumšajā režīmā balts teksts uz gaišas kartes («IRISS», «Autoparks», «Nākošā» ...) | IRISS sākums | Sākums paliek gaišs (karte), teksts tumšs |
| «Nospied un tur, lai kārtotu vai pievienotu», «Izvēlies, ko likt sākumā un kādā izmērā» | IRISS un PRO sākuma režģis | Izņemts paskaidrojums; ilgais nospiediens darbojas |

## Bija -> tagad (darbības)

Neviena darbība nav pazudusi, izņemot 1. un 2. punktā nosaukto.

| Bija | Tagad |
| --- | --- |
| PDF apstiprinājumu ķekši (CSDD, Dīlera dati, AutoDNA, CarVertical) | Nav (1. punkts) |
| Dīlera dati: «Sūtīt klientam» | Pirmā, pilnā platumā |
| Dīlera dati: «Klienta valoda: LV» | «···» |
| Dīlera dati: «Klienta saite» | «···» |
| Dīlera dati: «Ģenerēt PDF ▾», «Ielasīt vēlreiz» | Otrajā rindā |
| Dīlera dati: «CheckThisReg», «auto-records.com» | «···»; ja ielase «datu nav» un marka der CheckThisReg - otrajā rindā izceltas |
| Dīlera dati: «Atgriezt maksājumu» / kredītu | «···» |
| Telefona «Dīlera atskaite»: 2×2 režģis | «Sūtīt klientam» pilnā platumā; «Pārbaudīt PDF» + «Ielasīt vēlreiz»; atmaksa redzama, kad pieejama; «···»: klienta valoda (bija augšā), klienta saite, CheckThisReg, auto-records.com |
| Izsoļu arhīvs bez ierakstiem: «Sūtīt klientam», «Ģenerēt…» (izslēgts), «Skatīt PDF» (izslēgts), «Rādīt izsoļu cenas» | Viena rinda. Kad parādās izsoles, PDF vai sūtījums - visas pogas atpakaļ |
| Foto: «Atvērt no datora…» | Telefonā «Pievienot foto» (tā pati failu izvēle) |
| Tabulas «+ Rinda» | Tāpat; tukšai tabulai tā ir vienīgā rinda |
| «Sūtīt», «PDF», «Vairāk» izvēlņu rindas | Tās pašas rindas, bez paskaidrojuma apakšteksta |
| Dīlera datu pārbaude: «Ielādēt» | Tāpat (paskaidrojums zem tās telefonā nav) |

## Attēli (390 px, gaišs un tumšs)

`pec-dileris-*` - dīlera datu avota lapa, `pec-dileris-vairak-*` - atvērts «···», `pec-izsoles-*` - Izsoļu portālu arhīvs ar tukšām tabulām,
`pec-dilera-atskaite-*` - telefona «Dīlera atskaite».

## Pārbaude

`npx tsc --noEmit`, `npx vitest run` (25 304 zaļi), `eslint` mainītajiem failiem, `next build`, `npx playwright test` (40 zaļi,
tostarp jaunais `e2e/telefons-labojumi.spec.ts`: kontrasts abos režīmos, «···», tukšā tabula un «+ Rinda»).

## Kas NAV pārbaudīts

- Īsts iPhone Safari un Android (tikai Chromium telefona režīmā).
- Vercel rīkjoslas elementa nosaukums (`vercel-live-feedback`) - redzams tikai preview vidē; ja poga paliek, B variants (Vercel iestatījumi).
- Skati, kam vajag ārējus pakalpojumus vai īstus datus: Google karte loģistikā (nav atslēgas), IRISS pasūtījums/piedāvājums ar datiem, partnera un
  konsultācijas detaļu lapas, rēķina skats, autoparka auto lapa, blogs ar ierakstu - atvērti tikai tukšie saraksti.
- Visi logi pēc kārtas (piem. sūtīšanas logs līdz galam, atmaksa, FLASH MAX) - atvērtas «Sūtīt», «PDF», «Vairāk» lapas un saraksta «···»; sūtīšanas logu
  pārbauda esošie e2e testi.
- Teksta saites teikumos (piem. «ss.lv», «Atvērt jaunā cilnē →») ir zemākas par 44 px - tās nav pogas, atstātas.
- Ātro vērtējumu īsie šabloni un šablonu teksti nav aiztikti (pēc Nila lūguma).

## 25.12: labojumi pēc nakts izstaigāšanas testa vidē

Ziņa no galvenās sesijas (11 punkti). Izdarīts tas, kas ir Nila 24.12 uzdevuma robežās (mana kļūda vai redzama izkārtojuma kļūda); pārējais - zemāk ar ieteikumu.

| # | Kas | Izdarīts | Ekrāni (`p25-*`) |
| --- | --- | --- | --- |
| 1 | IRISS slēdži kļuva par 44 × 44 apli (mans 24.12 «poga ≥ 44 px» noteikums) | Slēdži (`role="switch"`, `aria-checked`, klase ar `switch`) izslēgti no noteikuma | `1-logistika-*`, `1-piedavajums-*` |
| 2 | Autoparks tumšajā režīmā: augšā gaišs bloks, apakšā tumšs | Autoparks ir gaišs dizains - visa lapa paliek gaiša. B: pilns tumšais Autoparks (dizaina darbs, nav darīts) | `2-autoparks-*` |
| 3 | Mēneša atskaite telefonā bez sānu malām | 16 px malas | `3-atskaite-*` |
| 6 | Tukšs «Klienta komentārs» / «Avotu komentāri» lauks bez rāmja | Rāmis un fons redzams uzreiz | `6-klienta-komentars-*`, `6-avotu-komentars-*` |
| 7 | Parauga pasūtījums tumšajā: balts uz krēmkrāsas | Neitrāls rāmis, īss teksts («Nav īsts Stripe maksājums.») | `7-demo-*` |
| 8 | Ātrais vērtējums: iemesls «E-pasta sūtīšana nav iestatīta» loga apakšā | Iemesls tagad pie pogas «Sūtīt e-pastu» | nav ekrāna: e2e vidē e-pasts ir iestatīts |

Nav darīts (jauni funkcionāli darbi, nav Nila 24.12 uzdevumā - vajag Nila «jā»):

- 4. Dzēšana: rinda un skaitītājs paliek līdz pārlādei. Nav pārbaudīts.
- 5. Nepatiesā «nesaglabātas izmaiņas» josla un 2 POST pēc IRISS pasūtījuma izveides. Nav pārbaudīts, vai rodas dubults ieraksts.
- 9. Lauku pārbaude (tālrunis, gadi no > līdz, cena, VIN, gads). Ieteikums A: īss teksts pie lauka, saglabāt neļauj; B: tikai brīdinājums.
- 10. Agregātu lapas angliskie un tehniskie teksti. Ieteikums: aizvietot ar latviskiem (teksta darbs, Cursor grok-4.6).
- 11. Aktīvo skaits datorā un telefonā: cēlonis atrasts - datora grupa «Aktīvie» skaita arī **parauga** pasūtījumus, telefons tos neskaita (6 paraugi = 18 pret 12).
  Ieteikums A: datorā paraugus neskaitīt (kā telefonā, sānjoslā un rīta kopsavilkumā - Nila 7. audita lēmums); B: telefonā skaitīt.
- Galvenās sesijas «NELABO» saraksts («+» uzreiz izveido pasūtījumu, dīlera atskaite bez datiem ar «Dati gatavi», lauku augstums, «atvērts citā pārlūkā» baneris) - lēmums Nilam.
