# PRO admina lietojamības audits telefonā un datorā, 2026-12

Datums: 22.12.2026. Apjoms: `app/admin/**` un `components/admin/**` bez IRISS un pavadzīmēm. Etalons: jaunā pavadzīmju lapa zarā `pakete/2026-12-22-a` (`components/admin/waybill-ios/`).

- Maketi PIRMS/PĒC: [saraksts](maketi/admin-ios-2026-12/01-pasutijumu-saraksts.html), [pasūtījuma lapa](maketi/admin-ios-2026-12/02-pasutijuma-lapa.html), [VIN SCAN](maketi/admin-ios-2026-12/03-vin-scan.html). Atver failu pārlūkā; lapas no apakšas atveras ar «···» un «Sūtīt».
- Visas pogas un saites (949): [admin-ios-audits-2026-12-pogas.md](admin-ios-audits-2026-12-pogas.md).
- Drošie labojumi: atsevišķs PR no zara `fix/admin-ios-drosie`. Zemāk tie atzīmēti ar **[labots]**. Viss pārējais ir priekšlikumi un bez Nila lēmuma kodā netiek ieviests.

## 1. Kopsavilkums

1. **Pasūtījuma lapa ir garākais un sarežģītākais ekrāns.** Telefonā 3080 px un 76 vadīklas, datorā 107 vadīklas pirmajā cilnē un līdz 230 cilnē CSDD / LTAB. Sūtīšanai ir trīs līdzīgas pogas. Avotu saraksts jaucas ar klienta datiem.
2. **Pasūtījumu sarakstā telefonā redzami 4 pasūtījumi.** Rinda ir 116 px augsta, un kavētie ir zem nekavētajiem.
3. **VIN SCAN telefonā rezultāts sākas aiz ievades formas.** Līdz odometram jāritina vairāk nekā ekrāns.
4. **Četras apakšlapas telefonā bija pielipušas ekrāna malām** un sākās zem statusa joslas; trim no tām nebija cilņu joslas, rēķina lapai nebija arī nekādas atpakaļ saites. **[labots]**
5. **Vairākas darbības klusēja kļūdas gadījumā**, un šablona atjaunošana rakstīja «Atjaunots noklusējums» arī tad, kad serveris atteica. **[labots]**
6. **Tumšajā režīmā ātrā vērtējuma dati nebija salasāmi** (balts teksts uz balta fona). **[labots]**

Ieteicamā secība: vispirms saraksts (mazākais darbs, lielākais ieguvums), tad VIN SCAN, tad pasūtījuma lapa pa daļām.

## 2. Kā mērīts

- Lokāla produkcijas būve (`next build` + `next start`), failu krātuve ar 12 izdomātiem pasūtījumiem, 4 vērtējumiem, 2 partneriem un paraugu konsultāciju. Produkcijas atslēgu un datu nebija. Ārējie pieprasījumi no pārlūka bloķēti.
- 29 skati x 5 platumi (320, 390, 768, 1280, 1440) x gaišs un tumšs = 290 uzņēmumi. Papildus 11 pasūtījuma datora cilnes, telefona segmenti, lapas no apakšas.
- Skriptā mērīts: mērķi zem 44 px (ieskaitot neredzamo pieskāriena laukumu), nogriezts teksts, teksts līdz 8 px no malas, vadīklas bez nosaukuma, sticky elementi, JS kļūdas.
- VIN SCAN rezultāts ir sagatavots paraugs, nevis īsta skenēšana.

| Telefons 390, gaišs, visi skati kopā | Pirms | Pēc labojumu PR |
| --- | --- | --- |
| Mērķi zem 44 px | 204 | 139 |
| Nogriezti teksti | 13 | 0 |
| Teksti pie pašas malas | 19 | 1 |
| Vadīklas bez nosaukuma | 5 | 4 |

No atlikušajiem 139 mērķiem 18 ir ekrānlasītāja termiņa pogas sarakstā (vizuāli paslēptas), pārējie galvenokārt formu lauki ar 38 px augstumu (rēķins, partneris) un ātrā vērtējuma čipi. Datorā pogas lielākoties ir 28-36 px; tur tas ir pieņemami pelei, tāpēc nav mainīts.

**Nav pārbaudīts:** īsts iPhone un Safari (tikai Chromium ar telefona izmēriem), īsti Stripe pasūtījumi, e-pasta un WhatsApp sūtīšana, Smart-ID, maksas atskaišu pirkšana, relejs. Drošo zonu izmērus emulators neatdod, tie pārbaudīti kodā.

## 3. Skati

Svars: K - kritisks, A - augsts, V - vidējs, Z - zems. Attēlos no kreisās: telefons gaišs, telefons tumšs, dators.

### 3.1. Pasūtījumu saraksts

![Pasūtījumu saraksts](maketi/admin-ios-2026-12/ekrani/saraksts.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Telefonā rinda 116 px, redzami 4 pasūtījumi | Divas rindas: auto; statuss, produkts, VIN beigas. 62 px, redzami 7-8 (makets) |
| A | Kavētie ir zem tiem, kam vēl 46 h | Grupas Kavē, Šodien, Vēlāk |
| A | 6 paraugu pasūtījumi rādās kā «Kavējas 213 d» un ieskaitīti aktīvo skaitā, summā un rīta kopsavilkumā | Paraugi vienā sakļautā rindā, skaitītājos neiekļaut |
| V | Datorā dzēšana (sarkana) ir 26 px no summas labošanas katrā rindā | Labot un dzēst zem «···» |
| V | Datorā trīs melnas pogas blakus: Jauna klienta saite, Business saite, Jauns | Viena galvenā: Jauns pasūtījums |
| V | Datorā divi filtri ar vienādu nosaukumu «Visi» blakus | Rezultāta filtram nosaukums «Visi rezultāti» |
| V | 768 px platumā klienta un datuma ailes aiz labās malas, tabula jāritina | Zem 1024 px rādīt telefona sarakstu |
| V | Poga «Dzēst» kļūdas gadījumā klusēja | Paziņojums **[labots]** |
| V | Tumšajā «+» bija melns uz tumši pelēka | Balts **[labots]** |
| Z | «Zemāk redzami arī parauga pasūtījumi (ja ieslēgti)» neko nepasaka | Noņemt teikumu, atstāt «Stripe nav pieejams» un pogu «Mēģināt vēlreiz» |
| Z | «Jauna klienta saite» izveido ierakstu serverī jau loga atvēršanas brīdī | Veidot pie pirmās darbības |
| Z | Vienu reizi reģistrēta React hidratācijas kļūda #418 (390, tumšs), atkārtot neizdevās | Atlikušo laiku rēķināt tikai pārlūkā |

### 3.2. Neapmaksātie

![Neapmaksātie](maketi/admin-ios-2026-12/ekrani/neapmaksatie.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | «Paslēpt» kļūdu nerādīja, to varēja spiest vairākas reizes | Paziņojums un bloķēšana **[labots]** |
| V | «Kopēt saiti» neapstiprināja, ka nokopēts | Paziņojums **[labots]** |
| V | Pogas 32 px, cilnes 32 px | 44 px **[labots]** |
| V | Vienlaikus rāda «Neizdevās ielādēt» un «Nav neapmaksātu pasūtījumu» | Kļūdas gadījumā tukšo stāvokli nerādīt, dot «Mēģināt vēlreiz» |
| Z | Atgādinājuma logs aizveras tikai ar «Atcelt» (nav Escape un fona) | Pāriet uz `AdminResponsiveModal` |

### 3.3. Pasūtījuma lapa

![Pasūtījuma lapa](maketi/admin-ios-2026-12/ekrani/pasutijums.webp)
![Telefona skati un lapas no apakšas](maketi/admin-ios-2026-12/ekrani/pasutijums-telefons.webp)
![Datora cilnes: CSDD / LTAB, Dīleris, EST, Kopsavilkums](maketi/admin-ios-2026-12/ekrani/pasutijums-avoti-dators.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| K | Trīs sūtīšanas ieejas: «Sūtīt atskaiti», «Nosūtīt klientam» un dokā «Sūtīt». Atšķirība (atskaite vai portfeļa faili) redzama tikai izvēlnē «Vairāk» | Viena «Sūtīt»; lapā abas darbības ar skaidriem nosaukumiem (makets) |
| A | Telefonā divas līdzīgas navigācijas: čipi Kopsavilkums, Avoti, Bojājumi... un segmenti Dati, Komentāri, Kopsavilkumi. Vārdi atkārtojas | Paliek segmenti; avotu izvēle atveras kā lapa no apakšas |
| A | Čipi tikai aizritina lapu. «Foto» un «Komentāri» ved uz to pašu vietu (2278 px) | Čips ved uz savu sadaļu vai to nerāda |
| A | Avoti trīs izskatos: rinda, kartīte divās kolonnās, atvērts EST bloks. «Nav ielasīts · 2» divas reizes pēc kārtas | Viens saraksts: ar datiem augšā, bez datiem vienā rindā ar skaitu |
| A | Datora cilnes divās joslās pa 7 un 8, saīsinājumi DK, SWE, FIN, NL REĢ., ASV un angļu «AUCTION» | Vertikāls avotu saraksts pa kreisi ar pilniem nosaukumiem un statusu (makets) |
| A | Datorā darbības četrās vietās: augšējā josla, Pielikumi, labā mala, apakšējā josla. Copilot un FLASH MAX divreiz | Viena darbību kolonna, viena galvenā poga |
| A | 768 px platumā cilnes gāja aiz malas, «CARFAX» un «Kopsavilkums» nogriezti | Abas joslas ietilpst **[labots]**; garākais nosaukums «Kopsavilkums» 768 px joprojām saīsināts, to risina avotu saraksts maketā |
| V | Telefonā komentāru atzīme «Ir» bija melna uz melna | Balta **[labots]** |
| V | Datorā cilņu josla ir sticky | Skat. 7. sadaļas 1. jautājumu |
| V | Avotu blokiem datorā ir biezas krāsainas kreisās malas, pret īpašnieka noteikumu | Statusa punkts virsrakstā, kā maketā |
| V | Kopsavilkumā virsraksts «APPROVED BY IRISS» | «IRISS slēdziens» |
| V | «Rādīt laukus» pie katra bloka, dažādi noklusējumi | Viens slēdzis lapai, blokā bultiņa |
| V | Atpakaļ poga datorā pieskaras loga augšmalai | 16 px atkāpe |
| V | Tukšā blokā aktīva izskatās sarkanā «Nodzēst laukus» | Rādīt tikai, ja ir ko dzēst |
| V | Kopēšanas pogas kļūdas gadījumā klusēja | «!» un «Neizdevās nokopēt» **[labots]** |
| V | «Pasūtījums atvērts arī citā pārlūkā» parādās arī uzreiz pēc paša iepriekšējās atvēršanas | Nerādīt tai pašai ierīcei |
| Z | Krātuves kļūda: «Pārbaudi Vercel env un veic Redeploy» | «Saglabāšana nedarbojas, izmaiņas var pazust» un tehniskā daļa aiz «Diagnostika» |
| Z | Cenas divos pierakstos: «0,18 €» un «€0.18» | Visur «0,18 €» |

### 3.4. Ātrā pārbaude, VIN SCAN un dīlera dati

![VIN SCAN rezultāts](maketi/admin-ios-2026-12/ekrani/vinscan-rez.webp)
![Ātrā pārbaude](maketi/admin-ios-2026-12/ekrani/vinscan.webp)
![Dīlera dati](maketi/admin-ios-2026-12/ekrani/dilera.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Pēc pārbaudes forma paliek pilnā izmērā; rezultāts sākas pēc aptuveni 950 px | Forma sakļaujas, virsraksts ir auto (makets) |
| A | Galvenais (pasūtījuma izveide) telefonā ir teksts bez pogas izskata, tāds pats kā «Skenēt no jauna» | Viena pilna platuma galvenā poga |
| V | Trīs kopēšanas darbības: «Kopēt», «Kopēt tekstu», «JSON» | Zem «···» ar nosaukumiem, kas saka, ko kopē |
| V | Viena lapa ar trim nosaukumiem: Ātrā pārbaude, VIN pārbaude, VIN SCAN | «Ātrā pārbaude» visur; VIN SCAN tikai avotu blokam |
| V | Datorā ievades laukam rāmis rāmī, teksts pieskaras iekšējai malai; tāds pats rāmis ap saitēm | Iekšējam laukam bez apmales |
| V | Telefonā formas lauki gandrīz nav atšķirami no fona | `--fill` tonis kā pavadzīmēs |
| V | Dīlera datu «Ielādēt · 0,00 €» ir sticky apakšā | Darbības josla, nevis galvene; atstāts |
| V | Saglabāto pārbaužu filtrs aizņem 7 laukus arī tad, ja saraksts ir tukšs | Rādīt, kad ir ieraksti; telefonā aiz «Filtrs» |
| Z | «Izveidot manuālo pasūtījumu» telefonā, «manuālu» datorā | Vienāds teksts |

### 3.5. Izsoļu arhīvs

![Izsoļu arhīvs](maketi/admin-ios-2026-12/ekrani/arhivs-vin.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| V | «TheCarApi izslēgts (nav apmaksāts / nav atslēgas)» divreiz, otrreiz kā neaktīva poga | Viens teikums, poga «Meklēt izsolēs» neaktīva |
| V | Pogas 30 px, «i» 18 px | 44 px pieskāriens **[labots]** |
| V | «i» skaidrojums izgāja aiz ekrāna | Ietilpst kartītē **[labots]** |
| V | «Dzēst šo VIN no arhīva» blakus «Meklēt», arī ja ieraksta nav | Rādīt tikai, ja ieraksts ir; atdalīt |
| Z | «Gājiena kursors», «Nolasīt nākamo soli» | «Turpināt nolasīšanu», «Sākt no jauna» |

### 3.6. Ātrie vērtējumi

![Saraksts](maketi/admin-ios-2026-12/ekrani/atrie.webp)
![Vērtējums](maketi/admin-ios-2026-12/ekrani/atrais.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| K | Tumšajā telefonā auto dati, trūkstošo datu bloks un pogas bija balti uz balta | Pareizi toņi **[labots]** |
| A | Bez tīkla pogas palika «Ielasa…» un vairs nereaģēja | Kļūdas teksts, poga atkal aktīva **[labots]** |
| A | Lapa pielipusi malām un zem statusa joslas; atpakaļ saite 14 px augsta | Atkāpes un 44 px **[labots]** |
| A | Divi komentāru redaktori: «Komentārs klientam» un zemāk «Vēstule klientam» | Viens redaktors, viena sūtīšana |
| V | Apakšējā josla ar piecām dažādu krāsu pogām aizņem 100 px | Viena galvenā «Pabeigts», pārējais zem «···» |
| V | Sarakstā virsraksts ir vietnes adrese (`example.com`), nevis auto | Marka un modelis, ja zināms |
| Z | «WA» ir teksts zaļā aplī | WhatsApp ikona kā citur |

### 3.7. Konsultācijas

![Saraksts](maketi/admin-ios-2026-12/ekrani/konsultacijas.webp)
![Konsultācija](maketi/admin-ios-2026-12/ekrani/konsultacija.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Telefonā 8 soļi pa 23 px, nosaukumi nogriezti; josla bija sticky | Četri rindā, pilni nosaukumi, telefonā nav sticky **[priekšlikums]** |
| V | Virsraksts ir tehniskais ID | Klienta vārds un auto, ID mazāks. ID vairs neiziet no ekrāna **[labots]** |
| V | Statuss «paid» | «Apmaksāts» **[labots]** |
| V | Tumšajā parauga paziņojums nebija salasāms | Salasāms **[labots]** |
| V | Lapa nelieto kopīgās kartītes, rāmji un burti atšķiras no pasūtījuma | Pāriet uz tām pašām komponentēm |

### 3.8. Partneri

![Partneri](maketi/admin-ios-2026-12/ekrani/partneri.webp)
![Partneris](maketi/admin-ios-2026-12/ekrani/partneris.webp)
![Pieteikumi](maketi/admin-ios-2026-12/ekrani/pieteikumi.webp)
![B2B statistika](maketi/admin-ios-2026-12/ekrani/partneri-stat.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Pieteikumi un B2B statistika telefonā bez cilņu joslas un atkāpēm | Čaula tās uzskatīja par partnera kartīti **[labots]** |
| A | Partnera lapa arī datorā pieskārās sānjoslai | Atkāpes **[labots]** |
| V | Partneru saraksts telefonā ir zem ielūguma formas, 880 px no augšas | Vispirms saraksts, ielūgums aiz «+» |
| V | Oranža poga ar «B2B» žetonu katrā darbībā, lai gan visa lapa ir B2B | Kopīgais pogu stils bez žetona |
| V | «Noraidīt» 24 px blakus «Apstiprināt» 44 px | Vienāds augstums, starp tām atstarpe |
| V | Partnera lapa 3745 px bez sadaļu navigācijas | Rindas ar sadaļām: Konts, Cenas, Poga, Rekvizīti |

### 3.9. Rēķini

![Rēķini](maketi/admin-ios-2026-12/ekrani/rekini.webp)

Atsevišķa rēķina lapa attēlā nav ielikta, jo noklusējuma teksts satur izdevēja vārdu.

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| K | Rēķina lapā telefonā nebija ne cilņu joslas, ne atpakaļ saites | «‹ Atpakaļ» uz rēķinu sarakstu **[labots]** |
| V | Divi virsraksti: «Rēķins PKD-…» un «PKD komisijas rēķins» | Viens |
| V | Summa kā «96.09», datums kā brīvs teksts | «96,09 €», datuma izvēle |
| V | «Izveidot jaunu rēķinu» uzreiz izveido numuru | Numuru piešķirt, saglabājot |

### 3.10. Izmaksas un statistika

![Izmaksas](maketi/admin-ios-2026-12/ekrani/izmaksas.webp)
![Statistika](maketi/admin-ios-2026-12/ekrani/statistika.webp)
![Pretrunu statistika](maketi/admin-ios-2026-12/ekrani/pretrunas.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| V | Kļūda «save_failed» | «Neizdevās saglabāt.» **[labots]** |
| V | Izmaksās katrs avots 143 px, no tiem 50 px pogai «Labot» | Rinda ar summu; labošana, pieskaroties |
| V | Atzīme «live» | «Reāllaikā» |
| V | Statistikā četras ailes 390 px platumā: «Numurzīm…» divreiz | Rindas ar pilnu nosaukumu |
| V | Mēneša bultas 13 x 19 px, periodu pogas 26-32 px | 44 px **[labots]** |
| Z | Pretrunu statistikā telefonā nebija atpakaļ | Ir **[labots]** |

### 3.11. Sākums un rīta kopsavilkums

![Sākums](maketi/admin-ios-2026-12/ekrani/pro.webp)
![Rīta kopsavilkums](maketi/admin-ios-2026-12/ekrani/kopsavilkums.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Kavētie paraugi ir pirmie sešos ierakstos «Pasūtījums · Kavējas 213 d» | Paraugus neskaitīt |
| V | Rindās VIN, nevis auto | Marka un modelis, zem tā VIN beigas |
| V | «Pasūtījumi» ir gan sākuma sadaļā, gan «Vairāk» | Sākumā atstāt biežākās sešas |
| Z | «Visas sad…» nogriezts | «Visas» |

### 3.12. Teksti, blogs, agregāti, demo dīleri

![Teksti](maketi/admin-ios-2026-12/ekrani/teksti.webp)
![Blogs](maketi/admin-ios-2026-12/ekrani/blogs.webp)
![Agregāti](maketi/admin-ios-2026-12/ekrani/agregati.webp)
![Demo dīleri](maketi/admin-ios-2026-12/ekrani/demo.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| K | «Atjaunot noklusējumu» rakstīja, ka izdevies, arī pie servera kļūdas | Rāda kļūdu **[labots]** |
| A | «Atjaunot noklusējumu» izdzēš savu tekstu bez jautājuma | Apstiprinājums (maina soli, tāpēc nav drošajos) |
| A | Telefonā saraksts un redaktors izgāja aiz malas | Ietilpst **[labots]** |
| A | Telefonā redaktors ir zem 27 šabloniem; pēc izvēles nekas redzams nemainās | Izvēle atver redaktoru atsevišķā lapā |
| V | Agregātos «(backfill)», «(promote)» | «Iemācīties no vēstures», «Sagatavot kandidātus» |
| V | Blogā datums 2026-09-13, nosaukums nogriezts | 13.09.2026, divas rindas |
| Z | Demo dīleros lauks «Slugs» | «Adrese saitē» |

### 3.13. Pieslēgšanās

![Pieslēgšanās](maketi/admin-ios-2026-12/ekrani/login.webp)

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| V | «Sign in with Google» | «Pieteikties ar Google» **[labots]** |
| V | Saites 17 px augstas | 44 px **[labots]** |
| V | Nav tumšā režīma, vakarā balts ekrāns | Tie paši toņi kā adminā |
| Z | Parolei nav «Rādīt» | Poga laukā |

### 3.14. Kopīgi visām lapām

| Svars | Kas traucē | Risinājums |
| --- | --- | --- |
| A | Tīkla kļūdas pārlūka valodā: «Failed to fetch», «Load failed»; API kodi kā «not_found» | `adminErrorLv` vairāk nekā 50 vietās **[labots]** |
| V | Īsas lapas telefonā ritinājās 80 px tukšumā | Fons līdz apakšai **[labots]** |
| V | Tumšajā cilņu josla bija gaiši pelēka ar neredzamām ikonām | Tumša, ikonas redzamas **[priekšlikums]** |
| V | «Iziet» kļūdas gadījumā klusēja | Paziņojums **[labots]** |
| V | Čaulas «‹ Atpakaļ» ir zils, lapu iekšējās saites melnas | Viens stils bez krāsas |
| V | Skaitlis pie «Vairāk» (22) ir visu sadaļu summa, nav saprotams | Skaitlis tikai pie konkrētas sadaļas |

## 4. Pogas un to stāvokļi

Pilnā tabula ar vietu kodā ir atsevišķā failā. No 949 elementiem 216 sūta pieprasījumu.

- **Mirušas pogas:** nav. Neviena `button` bez darbības.
- **Tukšas kopsaites:** nav pārbaudīts katrs dinamiskais `href`.

Pogas, kurām trūka atgriezeniskās saites:

| Poga | Kas notika | Statuss |
| --- | --- | --- |
| Paslēpt (neapmaksātie) | Kļūda klusa, dubultklikšķis sūtīja divreiz | labots |
| Kopēt saiti (neapmaksātie) | Nav apstiprinājuma | labots |
| Dzēst manuālo pasūtījumu | Kļūda tikai konsolē | labots |
| Iziet (dators un telefons) | Bez tīkla nekas nenotika | labots |
| Atjaunot visus avotus, Mēģināt vēlreiz, Nav zaudējumu, Ir zaudējumi | Kļūda klusa; bez tīkla palika «Ielasa…» | labots |
| Atkārtot (vērtējuma automātika) | Kļūda klusa | labots |
| Kopēt VIN (vērtējums), kopīgā kopēšanas poga | Kļūda klusa | labots |
| CheckThisReg · atjaunot | Kļūda klusa | labots |
| Pārbaudīt vēlreiz (CSDD maksas izziņa) | Nav ielādes, nav kļūdas, varēja spiest vairākkārt | labots |
| Atjaunot noklusējumu (šabloni) | Nepatiess «Atjaunots noklusējums» | labots |
| Saglabāt, Sūtīt testu, Atjaunot versiju (šabloni) | Bez tīkla klusēja | labots |
| Atjaunot vienu avotu (vērtējuma VIN SCAN bloks) | Kļūda klusa | paliek |
| Labot visas (faktu pārbaude) | Kļūda redzama logā | kārtībā |
| Skenēt vēlreiz (pasūtījums) | Kļūda redzama statusā | kārtībā |

Dubultklikšķis: pārējās naudas un sūtīšanas pogas ir bloķētas darbības laikā vai pazūd pēc pirmā klikšķa. Pārbaudīts, lasot kodu, nevis ar īstiem maksājumiem.

## 5. Maketu principi

- Lieli virsraksti, zem tiem VIN un statuss. Grupētas rindas ar 44 px augstumu. Retākās darbības lapā no apakšas.
- Viena aizpildīta poga ekrānā. Statuss ir punkts un vārds; teksts nav krāsains.
- Galvene un cilnes ritinās līdzi, nekas nav sticky.
- Datorā saraksts un detaļa blakus: rindas izvēle maina labo pusi, neatstājot sarakstu.
- Kustība 150-300 ms: lapa no apakšas ar vieglu atsperi, pāreja no saraksta uz detaļu, segmentu slīdnis, odometra skaitlis, ielāde tajā pašā vietā bez lēciena. Ar `prefers-reduced-motion` viss notiek uzreiz.
- Maketi pārbaudīti 320, 390, 1280 un 1440 px platā logā, gaiši un tumši.
- Neviena funkcija nav noņemta. Pārvietotās: summas un datuma labošana, dzēšana, klienta un Business saite, eksports (saraksts); atsauksmes lūgums, apmaksas pieprasījums, DNA/CV/AR/CTR/INFO/CC, Tirgus, Adify, Atjaunot no rezerves (pasūtījums); JSON, CSV, avotu izvēle (VIN SCAN).

## 6. Priekšlikumi ar PIRMS/PĒC, gaida Nila lēmumu

Šie nav kodā. Lielie ir trīs maketi: [saraksts](maketi/admin-ios-2026-12/01-pasutijumu-saraksts.html), [pasūtījuma lapa](maketi/admin-ios-2026-12/02-pasutijuma-lapa.html), [VIN SCAN](maketi/admin-ios-2026-12/03-vin-scan.html).

Konsultācijas soļi telefonā: četri rindā ar pilniem nosaukumiem, josla ritinās līdzi (kreisajā pusē pirms, labajā pēc).

![Konsultācijas soļi pirms un pēc](maketi/admin-ios-2026-12/priekslikumi/konsultacijas-soli.webp)

Cilņu josla tumšajā režīmā: tumšs fons, gaišas ikonas.

![Cilņu josla pirms un pēc](maketi/admin-ios-2026-12/priekslikumi/cilnu-josla-tumsa.webp)

## 7. Jautājumi Nilam

1. Pasūtījuma un konsultācijas cilnes datorā šobrīd ir sticky, bet noteikums saka «nekad». Vai noņemt? Garā avotu cilnē tad jāritina atpakaļ uz augšu; maketā to risina avotu saraksts pa kreisi.
2. Vai saraksta grupas Kavē, Šodien, Vēlāk var aizstāt kārtošanu «Jaunākie» kā noklusējumu?
3. Vai «Sūtīt atskaiti» un «Nosūtīt klientam» var likt zem vienas pogas «Sūtīt»?
4. Vai paraugu pasūtījumus neskaitīt kavējumos, summā un žetonos?
5. Maketā galvenā poga ir melna kā pavadzīmēs, bet PRO telefonā tagad ir zila. Kura paliek?
