# provin.lv mājaslapas audits un 3 dizaina virzieni (22.12.2026)

Produkcijas kods nav mainīts. Šeit ir atradumi, ieviešanas plāns un trīs sākumlapas maketi.

> **Papildināts 22.12.2026 (pēc Galvenā ziņas par Nila lēmumu):** trīs jaunie virzieni A, B un C neder, slīpējam esošo lapu. Maketi paliek tikai arhīvam. Redzamas izmaiņas ievieš tikai pēc Nila «jā»; gatavie priekšlikumi ir [šeit](#priekslikumi-kas-gaida-nila-ja).

## Īsumā

1. **Telefonā jauns apmeklētājs neredz ne cenas, ne to, kā pasūtīt.** 390 un 320 px platumā sīkdatņu logs aizsedz pasūtījuma kartīti. Pēc loga aizvēršanas VIN lauks joprojām nav redzams, līdz klients pieskaras paketei.
2. **Pirms audita apmaksas nav redzama piekrišana noteikumiem un atteikuma tiesību zaudēšanai**, lai gan noteikumos rakstīts, ka klients to atzīmē. Šis jāsakārto pirms dizaina.
3. **Spēcīgākais pierādījums ir paslēpts PDF failā.** Publiskajā paraugā ir Ford Galaxy ar 529 000 km Dānijā un 196 158 km Latvijā. Sākumlapa tā vietā rāda VW Passat līkni, kurā nekas nav noticis.
4. Teksti sola vairāk, nekā var pierādīt («Pilnīgākais Eiropā», «spēcīgāko Eiropā»), un vietām runā pretī noteikumam, ka PROVIN dod ieteikumus, nevis slēdzienu.
5. Tehniskais pamats ir labs: SEO, ātrums un lapu saites strādā. Lapu nevajag būvēt no jauna.

**Ieteikums:** vispirms 1.-4. darbs no plāna (labojumi bez jauna dizaina), tad virziens **C Piezīmes**. Tas vislabāk parāda, ar ko PROVIN atšķiras no automātiskas atskaites: cilvēks izlasa sludinājumu.

## Kā pārbaudīts

- Lokāla produkcijas būve (`next build`), Chromium, 390, 320, 1280 un 1440 px. LV: visas publiskās lapas. EN, RU, DE: sākums, pakalpojumi, BUJ, VIN dekoders (390 un 1440 px).
- Pasūtīšana: abas paketes, tukšs un nepareizs VIN, numurzīme, saite bez `https://`, tukšs e-pasts, dīlera datu apstiprinājums. Apmaksas un «Steidzami» atbildes bija aizstātas ar testa atbildēm.
- axe-core 10 skatos, Lighthouse telefona režīmā (lokāli, viens mērījums), produkcijas virsraksti, `canonical`, `hreflang`, vietnes karte un JSON-LD.

**Nav pārbaudīts:** īsta Stripe apmaksas lapa (arī uzņēmuma lauki tajā), e-pasti pēc pasūtījuma, īsti telefoni, Safari, ekrāna lasītāji, partneru konts pēc ielogošanās, apmeklējuma un konversijas dati.

Svars: **A** kavē pasūtīt vai rada juridisku risku; **B** mazina uzticību vai jauc; **C** pieslīpēšana. Apjoms: **S** līdz pusdienai, **M** ap dienu, **L** vairākas dienas (cilvēka darbs).

## Atradumi

### A. Vispirms

| Nr. | Kur | Kas traucē klientam | Labojums | Apjoms |
|---|---|---|---|---|
| A1 | Sākums, telefons, pirmais apmeklējums | Sīkdatņu logs aizņem ap trešdaļu ekrāna un aizsedz cenas. Reklāmas klikšķis nonāk pie kartes un sīkdatņu teksta. | Zema josla: viens teikums un divas vienādi redzamas pogas. Garo tekstu atstāt «Iestatījumos». Pasūtījuma kartīti pacelt virs kartes laukuma. | S |
| A2 | Sākums, telefons | VIN lauks un poga parādās tikai pēc pieskāriena paketei, bet nekas uz to nenorāda. «PROVIN audits» jau izskatās izvēlēts. | VIN lauks un «Turpināt» redzami uzreiz. Pakete, saite un e-pasts otrajā solī. Tā darbojas visi trīs maketi. | M |
| A3 | Audita pasūtīšana | Nav redzamu noteikumu, privātuma politikas, pilnvarojuma un atteikuma tiesību piekrišanas. Noteikumu 1.2. un 11. punkts saka, ka klients to atzīmē formā. | Neatzīmēta izvēles rūtiņa pirms apmaksas. Gatavs teksts jau ir `Order.checkoutConsent`. Serverim sūtīt tikai īsto izvēli. Formulējumu apstiprina Nils vai jurists. | M |
| A4 | Pasūtījuma kartīte: LV 320 px, DE 390 px | Pakešu rindas iziet ārpus kartītes. Vācu versijā «99,99 €» ir nogriezts. | Atļaut rindas tekstam sarauties (`min-width: 0`), žetonu likt zem nosaukuma. Pārbaudīt visas 4 valodas 320 px. | S |
| A5 | `/paldies` bez pasūtījuma | Ikviens, kas atver adresi, redz «Paldies! Maksājums saņemts». Klients ar nepabeigtu maksājumu var nodomāt, ka samaksājis. | Bez derīgas sesijas rādīt neitrālu tekstu: «Maksājumu šeit neredzam. Pārbaudi e-pastu vai raksti mums.» | S |
| A6 | `public/*.html` | Iekšējie dizaina koncepti ir atverami produkcijā bez piekļuves (pārbaudīti 5, visi atbild 200). Vairākos ir pilna garuma VIN; vai tie ir izdomāti, nav noskaidrots. | Izņemt no `public/`. Pirms tam pārbaudīt VIN izcelsmi. Dzēšana neizņem failus no repo vēstures. | S |

![Telefona pirmais skats un nogrieztās cenas](maketi/majaslapa-2026-12/attels/audits-telefons.webp)

### B. Uzticība, teksti, pasūtīšana

| Nr. | Kur | Kas traucē klientam | Labojums | Apjoms |
|---|---|---|---|---|
| B1 | Sākums | Nav redzams, ko audits atrod. Līkne rāda mierīgu Passat, un punkti salikti vienādos attālumos, lai gan laiks starp tiem atšķiras. | Ford Galaxy gadījums sākumlapā: 529 000 km, 29 mēneši bez ierakstiem, 196 158 km. Līknei īsta laika ass. | M |
| B2 | Sākums, Par PROVIN | «Pilnīgākais vēstures datu pārklājums Eiropā», «spēcīgāko auto vēstures atskaiti Eiropā», «Vienmēr vairāk nekā standarta maksas atskaitē» nav pierādāmi. | Izņemt visās 4 valodās. Vietā konkrēts: «Salīdzinām ierakstus ar sludinājumu un pasakām, kas nesakrīt.» | S |
| B3 | Sākums, kājene, audita paraugs | «Palīdzam izlemt - pirkt, pārbaudīt vai atteikties», «vienā pamatotā slēdzienā», paraugā «nav ieteicama iegādei». Tas ir slēdziens, bet kājenē lēmumu pieņem klients. | «Pēc audita pārrunājam, kas zināms, kas nesakrīt un ko pārbaudīt klātienē.» Paraugam sagatavot versiju ar tādu pašu nostāju. | S + paraugs |
| B4 | Sākums, pakalpojumi, BUJ | Izcelti partneru nosaukumi un pārbaužu skaits («vismaz 2, parasti 3», «carVertical integrācija»). Tas PROVIN pārvērš par citu atskaišu komplektu, un pircējs salīdzina tikai cenu. | Pārdošanas tekstos rakstīt, ko klients uzzina. Avotus atstāt noteikumos un pašā atskaitē. | M |
| B5 | Par PROVIN, blogs, paraugs | IRISS ir virsrakstos, meta aprakstos un parauga beigās. Jaunam klientam nav skaidrs, no kā viņš pērk. | Pārrakstīt PROVIN vārdā: kas skata auto, cik ilgi, kā strādā. Vajag Nila lēmumu par blogu un video. | M |
| B6 | Audits un dīlera dati | «Visi avoti, analīze un konsultācija» pret «100% atmaksa» neparāda, kad pietiek ar 24,99 €. | Viens salīdzinājums ar 6-7 rindām, kā A un B maketā, arī «Ja datu nav». | S |
| B7 | Kam domāts audits | Pakalpojumos: «Padziļināta izpēte no ārvalstīm ievestiem auto». VIN lapā: «visiem auto». Vietējā auto pircējs var aiziet. | Visur vienādi: jebkuram auto, ko apsver pirkt. | S |
| B8 | Dīlera datu atmaksa | Sākumlapā «ja datu nav». Sīkajā skaidrojumā pakalpojums ir izpildīts, ja ir kaut viens odometra ieraksts. | Visur: «Ja neatrodam nevienu ierakstu, atmaksājam pilnu summu.» Blakus: «Ja auto apkopts citur, ierakstu var būt maz.» | S |
| B9 | Bezmaksas VIN pārbaude | Teksts sola novērtēt, vai auto vērts pārbaudīt. Poga tikai atšifrē VIN. Komentāru saņem citā formā. | Divi skaidri nosaukumi: «Atšifrēt VIN» (uzreiz) un «Iesūtīt sludinājumu» (komentārs e-pastā). | S |
| B10 | E-pasta logs | Var turpināt ar tukšu lauku. Nav redzamas aizvēršanas pogas, fokuss paliek zem loga un ar Tab iziet no tā. | E-pastu likt formas otrajā solī, obligātu, ar paskaidrojumu. Atsevišķo logu izņemt. | M |
| B11 | VIN kļūdas | Viena un tā pati kļūda parādās divreiz. Ja ievadīts burts O, teksts nesaka, kas par vainu. | Viena kļūda pie lauka, zīmju skaitītājs un «VIN kodā nav burtu I, O un Q». | S |
| B12 | Lauki telefonā | Redzami tikai garie paraugi laukos, un tie ir nogriezti. Rakstot tie pazūd. Bezmaksas formā tā ir pieciem laukiem. | Pastāvīgi nosaukumi virs laukiem. Bezmaksas formā prasīt saiti un e-pastu, pārējo neobligāti. | S |
| B13 | Rēķins uzņēmumam | Pirms apmaksas nav redzams, ka var pirkt kā uzņēmums. | Viena rinda pie pogas: «Uzņēmuma datus rēķinam ievadīsi apmaksas lapā.» | S |
| B14 | Atsauksmes | «Google · visas ar 5 zvaigznēm», bet lapā ir tikai izlase, un vērtējums ierakstīts kodā. | «5,0 Google» ar saiti un pārbaudes datumu. Izcelt vienu konkrētu atsauksmi, nevis karuseli. | S |
| B15 | «Populārākais» | Pie audita nav redzams, uz kādiem datiem tas balstīts. | Izņemt žetonu vai pārbaudīt pasūtījumu skaitu. | S |

![Dubultā kļūda, tukšais e-pasta logs un forma bez lauku nosaukumiem](maketi/majaslapa-2026-12/attels/audits-pasutisana.webp)

### C. Pieslīpēšana

| Nr. | Kur | Kas traucē | Labojums | Apjoms |
|---|---|---|---|---|
| C1 | Kontrasts | Pelēkais `#71717b` uz melna ir 4,0-4,3:1 (vajag 4,5:1), pelēkais virsraksts «Par PROVIN» 2,7:1. axe to atrod 9 no 10 skatiem. | Gaišāks sekundārais pelēks. | S |
| C2 | Pieskāriena mērķi | Zem 44 px: VIN/numurzīmes slēdzis (33), pakalpojumu cilnes (33), «Partneriem» (34), «Lasīt visu» (13), kājenes saites (20). | Vismaz 44 px augsts pieskāriena laukums. | S |
| C3 | Pasūtīšanas josla telefonā | Peld pāri saturam un aizsedz tekstu. Ved uz to pašu kartīti. | Izņemt, ja VIN lauks ir pirmajā ekrānā, vai atstāt tikai garajās lapās. | S |
| C4 | Atkārtošanās | «VIN koda pārbaude un auto vēstures pārbaude» ir divās sadaļās un vairākās lapās. Sākumlapa telefonā ir ap 8800 px gara. | SEO skaidrojumu atstāt `/vin-koda-parbaude`, sākumā viena saite. Maketi telefonā ir ap 4800-6300 px. | S |
| C5 | Ātrums | Lighthouse 87. LCP 2,0 s, CLS 0, TBT 420 ms. Lielākie faili: Google skripts 172 KB, fona tekstūra 142 KB. | Izņemt fona tekstūru un kartes punktus, samazināt sākumlapas CSS. Jaunie virzieni to izdara paši. | S |
| C6 | SEO | Pamati kārtībā: `canonical`, `hreflang`, vietnes karte, FAQ un cenu dati ir. Vecās adreses pāradresē pareizi. | Maketu H1 saglabāt atslēgvārdus. Struktūras datu aprakstos izņemt avotu skaitu. | S |

## Kāpēc lapa izskatās pēc šablona

![Trīs sadaļas no pašreizējās sākumlapas](maketi/majaslapa-2026-12/attels/audits-sabloni.webp)

| Pazīme | Kur redzama | Kāpēc tas traucē |
|---|---|---|
| Sešas vienādas kartītes 3 x 2 | «Pilnīgākais vēstures datu pārklājums» | Viss ir vienādi svarīgs, tāpēc nekas nav svarīgs. Avotu saraksts nepasaka, ko klients uzzinās. |
| Ikona kvadrātā, virsraksts, teikums, trīs reizes | «Ne tikai dati - palīdzība izlemt» | Šo rindu var pārlikt uz jebkura uzņēmuma lapu. |
| Mazs zils uzraksts lielajiem burtiem virs gandrīz katra virsraksta | «Ko vēl saņem ar auditu», «Atsauksmes», «Bez maksas, pirms pirkuma» | Atkārto virsrakstu un piešķir visām sadaļām vienu ritmu. |
| Viens vārds virsrakstā zilā krāsā | «audits», «Pilnīgākais» | Izcēlums bez nozīmes. Pretrunā ar noteikumu par krāsainu tekstu. |
| Gradienta teksts un milzīgs izgaistošs logo | «Sazinies ar mums», kājene | Lielākais elements lapā ir dekors, nevis pierādījums. |
| Melns fons, zils mirdzums, punktota Eiropas karte | Sākuma skats | Kartē nav datu. Telefonā tā paņem vietu, kur jābūt VIN laukam. |
| Žetoni un kapsulu pogas | «Populārākais», «Jaunums», «Atskaites piemērs» | Pārāk daudz formu cīnās par uzmanību. |
| Tukši saukļi | «Atskaite, kura nekad nebūs tukša», «Individuāla pieeja» | Nav pārbaudāmi. Reāls gadījums pārliecina vairāk. |

Īsti PROVIN elementi, ko saglabāt: logo, eļļas intervālu joslas dīlera datos, atskaites paraugi, tiešā valoda BUJ un blogā.

## Trīs virzieni

Visi maketi ir atverami bez interneta, pielāgojas telefonam un datoram, un VIN solis tajos strādā (piemēram, `WVWZZZ3CZJE123456`). Apmaksas poga nekur neved. Visos izmantots viens publiskā parauga gadījums ar anonimizētiem datiem un īstas Google atsauksmes (dažas saīsinātas). Logo forma nav mainīta. Avotu un partneru nosaukumu, sticky galvenes un krāsaina teksta nav; izņēmums ir logo un C maketā ievietotais atskaites fragments, kura dizains nav aiztikts.

**Kopīgais (Nila norāde 22.12 par premium dizainu):** viena vai divas burtu ģimenes, gandrīz melns, balts un viens zils akcents, 1 px līnijas, vienoti atstatumi starp sadaļām (128 px datorā, 80 px telefonā). Nav gradientu, ēnu, stikla efektu, ikonu rindu un emocijzīmju. Tumšā režīma nav nevienā maketā, tas būtu atsevišķs lēmums.

**Kustība (Nila precizējums 22.12).** Katram virzienam ir viens paraksta efekts, kas nāk no paša produkta, un dažas klusas mikrokustības: poga viegli piespiežas, cena uz pogas pārritinās, mainot paketi, otrais formas solis atveras, saišu pasvītrojums atkāpjas.

| | Paraksta efekts | Attēls |
|---|---|---|
| A | Līkne zīmējas līdzi ritināšanai, un skaitītājs rāda tikai īstus ierakstus. Pēc 529 000 km tas apstājas ar «Ierakstu nav», tad turpina no 196 158 km. | [3 kadri](maketi/majaslapa-2026-12/attels/efekts-a.webp) |
| B | Pēc 17. zīmes VIN burti no rūtiņām aizlido uz savām rindām un kļūst par ražotāju, šifru, modeļa gadu un sērijas numuru. | [3 kadri](maketi/majaslapa-2026-12/attels/efekts-b.webp) |
| C | Pildspalva pasvītro sludinājuma rindu, aizvelk līniju un uzraksta piezīmi. Cena pa to laiku aiziet uz 6 990 € un atpakaļ. | [3 kadri](maketi/majaslapa-2026-12/attels/efekts-c.webp) |

Bez papildu bibliotēkām (1-3 KB koda katrā). Mērījums 390 px platumā ar 4x palēninātu procesoru: vidēji 16,4-16,7 ms kadrā (60 kadri sekundē), sliktākais 20,1 ms, bez garām aizturēm. VIN lauku un pogu neviens efekts neaiztur. Ar `prefers-reduced-motion` viss saturs redzams uzreiz. Lietotas tikai funkcijas, kas pēc specifikācijas ir iOS 16.4, bet **īstā iPhone un Safari tas nav pārbaudīts**. B maketā ražotāju saraksts ir īss paraugs; ieviešot jāņem esošais VIN dekoders.

[Kļūdu stāvokļi telefonā](maketi/majaslapa-2026-12/attels/maketi-kludas.webp): nepareiza saite, tukšs e-pasts, neatzīmēta piekrišana. Kļūda ir pie sava lauka, izcelta ar rāmi un treknu tekstu, fokuss pāriet uz pirmo.

### A. Līkne

[Makets](maketi/majaslapa-2026-12/a-likne.html) · [dators](maketi/majaslapa-2026-12/attels/a-likne-dators.webp) · [telefons](maketi/majaslapa-2026-12/attels/a-likne-telefons.webp)

- **Doma:** nobraukuma līkne ar kritumu ir pirmais, ko klients redz, un tā pati līkne izstāsta auto dzīvi pa posmiem.
- **Tipogrāfija:** tikai Inter, lieli skaitļi.
- **Krāsas:** gandrīz melns pirmajā skatā, gaišs pārējais, zila tikai poga un logo.
- **Režģis:** līkne pilnā platumā, stāsta sadaļā līkne stāv uz vietas, un blakus mainās četri posmi.
- **Garums:** stāsta sadaļa ir gara, jo līkne zīmējas ritinot; telefonā lapa ir ap 6300 px.
- **Paliek:** Inter, tumšais sākums, zilā krāsa, logo.
- **Pret:** atkarīgs no viena spēcīga gadījuma. Logo zilais tumšajā fonā ir gaišāks nekā gaišajā, tāpat kā tagad.

### B. Protokols

[Makets](maketi/majaslapa-2026-12/b-protokols.html) · [dators](maketi/majaslapa-2026-12/attels/b-protokols-dators.webp) · [telefons](maketi/majaslapa-2026-12/attels/b-protokols-telefons.webp)

- **Doma:** lapa ir aizpildāms dokuments ar 17 VIN rūtiņām, un audita rezultāts ir protokols, kurā redzams arī tukšums starp ierakstiem.
- **Tipogrāfija:** Barlow Condensed virsrakstiem un skaitļiem, Inter tekstam.
- **Krāsas:** gandrīz balts fons, balts dokuments, gandrīz melnas 1 px līnijas, zila tikai poga un logo.
- **Režģis:** plānas tabulas līnijas, dokumenta lauki, nevis kartītes.
- **Paliek:** logo, zilā poga, atskaites tabulu loģika.
- **Pret:** var atgādināt valsts iestādi. Jāseko, lai neizskatās pēc oficiāla izraksta.

### C. Piezīmes (ieteiktais)

[Makets](maketi/majaslapa-2026-12/c-piezimes.html) · [dators](maketi/majaslapa-2026-12/attels/c-piezimes-dators.webp) · [telefons](maketi/majaslapa-2026-12/attels/c-piezimes-telefons.webp)

- **Doma:** kreisajā pusē ir sludinājums, labajā cilvēka piezīmes par to, kas tajā nav pateikts.
- **Tipogrāfija:** Newsreader virsrakstiem un piezīmēm, Inter sludinājumam un formai.
- **Krāsas:** balts, melns un zila pildspalvas līnija logo krāsā.
- **Režģis:** 12 kolonnas ar nevienādām daļām: sludinājums pret piezīmēm, liela cena pret mazāku.
- **Paliek:** logo, zilā krāsa, īsts atskaites fragments (nobraukuma līkne) kā pierādījums.
- **Pret:** jauns burtveids (ap 100 KB pirms papildu samazināšanas), un gaišā lapa ir lielākā pārmaiņa pret pašreizējo.

| | A Līkne | B Protokols | C Piezīmes |
|---|---|---|---|
| Atšķirība no automātiskas atskaites | Vidēja | Laba | Vislabākā |
| Efekts pirmajās sekundēs | Vislabākais | Labs | Labs |
| Ieviešanas apjoms | M-L | M | M |
| Līdzība tagadējai lapai | Lielākā | Maza | Maza |

Virzienus var savienot: C kā pamats un A līkne kā atsevišķa sadaļa ar gadījumu.

## Ieviešanas plāns

Katra rinda ir viens PR. 1.-5. darbs neprasa izvēlēties dizaina virzienu, bet redzamām izmaiņām vajag Nila «jā».

| Nr. | PR | Aptver | Apjoms | Gatavs, kad |
|---|---|---|---|---|
| 1 | Piekrišana un paldies lapa | A3, A5 | M | Bez piekrišanas nevar sākt apmaksu; `/paldies` bez sesijas neapgalvo, ka samaksāts |
| 2 | Telefona pirmais ekrāns | A1, A2, A4 | M | 390 un 320 px visās 4 valodās cena un VIN lauks redzami arī ar sīkdatņu joslu |
| 3 | Iekšējo konceptu izņemšana no `public/` | A6 | S | Vecās adreses atbild 404 |
| 4 | Teksti: solījumi, slēdzieni, avoti | B2-B4, B7-B9, B15 | M | LV/EN/RU/DE vienāds saturs, tulkojumu testi zaļi |
| 5 | Pasūtīšanas forma | B10-B13 | M | Viena kļūda pie lauka, e-pasts obligāts, visu var izdarīt ar tastatūru |
| 6 | Jaunā dizaina pamats | C1, C2, burtveidi, pogas, lauki | M | axe bez kontrasta kļūdām |
| 7 | Sākumlapa izvēlētajā virzienā | B1, B6, B14, C3-C5 | L | Vizuāla pārbaude 4 platumos un 4 valodās |
| 8 | Pakalpojumi, BUJ, VIN lapas | Tas pats dizains, mazāk atkārtojumu | M | Visas saites un SEO dati saglabāti |
| 9 | Par PROVIN un parauga PDF | B3, B5 | M | Nils apstiprinājis tekstu |

Pirms 2. un 7. darba vērts pierakstīt pašreizējos skaitļus: cik telefona apmeklētāju izvēlas paketi, ievada VIN un sāk apmaksu. Citādi nevarēs pateikt, vai izmaiņas palīdzēja.

## Jautājumi Nilam

1. Kurš virziens: A, B, C vai C ar A līkni?
2. Vai Ford Galaxy gadījumu drīkst likt sākumlapā? Tas jau ir publiskajā paraugā.
3. Kas apstiprina piekrišanas tekstu pirms apmaksas?
4. Vai IRISS jāizņem arī no «Par PROVIN», bloga un parauga PDF, vai tikai no reklāmas tekstiem?
5. Vai VW Passat piemērs dīlera datu sadaļā ir īsts auto? Ja nav, tas jāaizstāj vai jāapzīmē kā ilustrācija.
6. Vai VIN numuri iekšējos konceptos ir izdomāti?

<a id="priekslikumi-kas-gaida-nila-ja"></a>

## Priekšlikumi, kas gaida Nila «jā»

Šīs izmaiņas ir uztaisītas un pārbaudītas lokāli, bet izņemtas no kļūdu zara, jo maina izskatu vai tekstu. Kreisajā pusē PIRMS, labajā PĒC. Kods: [patch](maketi/majaslapa-2026-12/priekslikums-A1-B8-B12-C1-C2.patch), liekams virs zara `fix/majaslapa-kludas`.

**A1. Zema sīkdatņu josla telefonā.** Viens teikums, divas vienādas pogas, garais teksts iestatījumos. Zemā ekrānā pasūtījuma kartīte paceļas augstāk, tāpēc kartes laukums ir mazāks. 320 x 568 px josla joprojām daļēji aizsedz cenas.

![A1 pirms un pēc](maketi/majaslapa-2026-12/attels/pirms-pec-sikdatnes.webp)

**B12. Redzami lauku nosaukumi** pasūtījuma kartītē un bezmaksas sludinājuma formā.

![B12 pasūtījums pirms un pēc](maketi/majaslapa-2026-12/attels/pirms-pec-lauki.webp)

![B12 bezmaksas forma pirms un pēc](maketi/majaslapa-2026-12/attels/pirms-pec-bezmaksas-forma.webp)

**B8. Atmaksas teksts.** PIRMS: «100% atmaksa, ja datu nav». PĒC: «100% atmaksa, ja nav ierakstu», garākajos tekstos «Ja neatrodam nevienu ierakstu, atmaksājam pilnu summu».

**C1. Kontrasts.** Sekundārais pelēks `#71717a` kļūst `#8a8a94`; kontrasta kļūdu publiskajās lapās vairs nav.

**C2. Pieskāriena laukumi.** Mazām pogām un saitēm neredzams 44 px laukums; redzami mainās tikai pakalpojumu cilnes, atsauksmju bultas un pogas zem pasūtījuma kartītes (par dažiem pikseļiem augstākas).
