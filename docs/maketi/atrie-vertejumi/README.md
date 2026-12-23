# Ātrie vērtējumi

Makets ir ieviests (zars `feat/atrie-vertejumi`), izvēlēts 1A, 2A, 3A. Klienta tekstu tabula: `sabloni.md`.

## Ieviešanā citādi nekā maketā

| Maketā | Ieviests | Kāpēc |
| --- | --- | --- |
| Atbildes īsie teikumi | Esošie teikumi, līdz Nils apstiprina `sabloni.md` | Tie ir klienta teksti |
| Izņemtam sludinājumam ir gatavs teksts | Lauks tukšs, raksta operators; teksts ir `sabloni.md` | Tas pats |
| Priekšskatā viens noslēgums | Noslēgums un e-pasta aicinājums ar saiti | Priekšskats rāda tieši to, kas aiziet; e-pasta saturs nav mainīts |
| Nosūtītajā rāda pilnu vēstuli | Rāda saglabāto atbildi | Glabājas tikai atbildes teksts |
| - | «Teikumi»: meklēšana, zīmulis katram teikumam, «Pievienot savu» | Šabloni jālabo turpat |
| - | «Avoti un pārējais» -> «VIN SCAN kopskats» | Dīlera datu prognoze un pārējie VIN SCAN bloki nepazūd |
| Datora sānjosla | Esošā | Pārējo admina lapu izskats nemainās |

Teikumi glabājas «Tekstu šabloni» (cilne «Ātrie teikumi»), ar vēsturi un «Atjaunot noklusējumu».
Jauni lauki krātuvē, abi neobligāti: `commentVia` (WhatsApp) pieteikumam un `summary.listingRemoved` vērtējumam.
Pārbaude pret lokālu serveri: `npm run e2e:build`, `npx playwright test atrie`, attēli un mērījumi `scripts/admin-ios/atrie.mjs`.

# Makets

Atvērt: `index.html` (viens fails, bez tīkla). Augšā izvēlne ar visiem skatiem, variantiem B un PIRMS.
Visi dati ir izdomāti. PIRMS ir esošās lapas īsti ekrāni no lokālas vides ar tiem pašiem izdomātajiem datiem.

## Kā ir tagad

Mērīts esošajā lapā, 390 x 844 px, viens pieteikums ar datiem.

| Kas | Kur tagad (px no augšas) |
| --- | --- |
| Nobraukums | Grafiks 1264, vēlreiz avotu kopsavilkumā zem 3096 |
| Signāli | «Signāli e-pastam» 1584, vēlreiz kā karogi «Automātikā» 2764 |
| Avoti | 3096-5371, trīs dažādos izskatos |
| Komentāra ģenerēšana | Divās vietās: «Ģenerēt ar AI» 2327 un «✨ Flash» vēstules blokā aiz 5371 |
| Sūtīšana | Divās vietās: «Nosūtīt klientam» 2638 un «Nosūtīt e-pastu» 6443 |
| WhatsApp | Atver sarunu bez atbildes teksta, teksts jākopē pašam |

| No saraksta līdz nosūtītai atbildei | Tagad | Makets |
| --- | ---: | ---: |
| Pieskārieni, teksts no signāliem | 3 | 3 |
| Pieskārieni ar «Ģenerēt» | 4 | 4 |
| Pēdējā poga telefonā, attālums no lapas augšas | 3451 px (4,1 ekrāns) | redzama bez ritināšanas |
| Pēdējā poga datorā (1280 x 900) | 1881 px (2,1 ekrāns) | redzama bez ritināšanas |
| Lapas garums telefonā | 6693 px | 929 px |
| Pogas un lauki zem 44 px telefonā | 61 | 0 |

Pieskārienu skaits nemainās, pazūd meklēšana un ritināšana. Variants 2B noņem vēl vienu pieskārienu.

Pirmajā ekrānā (390 x 844): nobraukums 131, signāli 315, atbilde 531-709, pogas 770. 320 x 700 ekrānā redzams atbildes sākums, pārējais jānoritina.

## Kā ir maketā

- Saraksts: «Ātrie» blakus «Pasūtījumi». Vecākie augšā, atsevišķi tie, kam dati vēl ielasās.
- Vērtējums: auto, nobraukums, signāli, atbilde. Apakšā «Ģenerēt» un «Sūtīt».
- Signāla atzīme uzreiz maina atbildi, kamēr teksts nav labots ar roku. «Ģenerēt» var atsaukt.
- Km un datumi ir signāla labajā pusē un grafikā, klienta tekstā to nav.
- «Sūtīt» parāda pilnu tekstu un kanālu. WhatsApp atveras ar šo pašu tekstu, pēc tam atzīmē kā atbildētu.
- Km, datums, summa, avota nosaukums, pirkt / nepirkt vai solīts termiņš tekstā bloķē sūtīšanu. Termiņa aizsargs ir jauns.

## Jautājumi

1. Nobraukums: **A grafiks** (ieteicams, kritums redzams uzreiz) vai B četras rindas ar datumiem.
2. «Sūtīt»: **A ar priekšskatu** (ieteicams, nosūtītu e-pastu nevar atsaukt) vai B uzreiz, 6 sekundes var atsaukt.
3. Ja klientam ir arī tālrunis, pirmais kanāls: **A e-pasts** (ieteicams, nosūtīšana reģistrējas pati) vai B WhatsApp.

## Kur ir katra poga un lauks

| Tagad | Maketā |
| --- | --- |
| Saraksts: Gaida, Pabeigti, Noraidīti, Visi | Čipi: Gaida, Atbildēti, Noraidīti, Visi |
| Saraksts: meklēšana | Lauks augšā |
| Saraksts: konversija, «Pilna statistika» | «···» |
| Saraksts: iesūtīts, atlikušās stundas, «Nokavēts» | Cik ilgi gaida; iesūtīšanas laiks «Klients» |
| Saraksts: VIN | Datorā rindā; telefonā rindas «···» un vērtējumā |
| Saraksts: e-pasts, tālrunis | Rindā kanāls; pati adrese «Klients» |
| Saraksts: avotu punkti | «Dati gatavi», «Nav datu», «Dati ielasās», «Sludinājums izņemts» |
| Saraksts: «VIN jau pārbaudīts» | Vērtējums -> «Avoti un pārējais» |
| Saraksts: OCTA, TA beigusies | Vērtējums -> signāli un «Auto dati»; sarakstā vairs nav |
| Saraksts: «Eksportēts» | «Nopirka AUDITU» |
| Saraksts: «Noraidīt» | Rindas «···», ar atsaukšanu |
| Saraksts: «Rādīti 80 no ...» | Paliek zem saraksta (maketā ir 8 rindas) |
| «← Ātrie vērtējumi» | «‹ Ātrie» |
| Iepriekšējais / nākamais, kārtas numurs | «···»; pēc sūtīšanas galvenā poga «Nākamais» |
| Statuss Jauns, Procesā, Pabeigts, Noraidīts | «Gaida 31 h», «Atbildēts», «Noraidīts» augšā |
| Labot e-pastu, tālruni, «Saglabāt», paziņojums | «Avoti un pārējais» -> «Klients» |
| «Uzzināja» | «Klients» |
| Sludinājuma saite, «ss.lv» | «···» -> «Atvērt sludinājumu» |
| WhatsApp poga (4 vietas) | «Sūtīt» -> WhatsApp; tukša saruna «···» |
| Kopēt VIN, kopēt numuru | «···» |
| «Eksportēt uz pasūtījumu», «Pārvērst par pasūtījumu» | «···» un rinda «Pasūtījums» |
| «Pabeigts» | «···» -> «Pabeigt bez atbildes» |
| «Noraidīt» | «···» |
| Dzinējs, kārba, piedziņa, gads ar avotu | «Auto dati» |
| Dzinēja kods, AI minējums, «Saglabāt» | «Auto dati» |
| Modeļa galvenās problēmas, «Ģenerēt vēlreiz» | Signāls «Modeļa vājās vietas»; pilns saraksts «Avoti un pārējais» |
| LTAB negadījumi | Signāls un līnija grafikā; detaļas avotā LTAB |
| Nobraukuma grafiks, kritums, valstis | Pirmā kartīte |
| Rādījuma tips un avots | Pieskāriens grafikam: visi rādījumi |
| Signāla atzīme | Rindas kreisā puse |
| Labot signālu, atjaunot automātisko, dzēst | Rindas labā puse |
| «+ Pievienot signālu» | «Pievienot» |
| Piedāvājums AUDITS, Dīlera dati, bez piedāvājuma | Rinda «Piedāvājums» zem teksta |
| «Ieteicams piedāvāt» | Tajā pašā lapā zem katra produkta |
| Šablonu cilnes un čipi (2 vietas) | «Teikumi», tās pašas 7 tēmas un visi teikumi |
| 7 tēmu lauki vēstules blokā | Viens atbildes teksts |
| Fakti pie tēmām | Signālu labā puse un avoti |
| Noslēguma ķeksis | «Piedāvājums» |
| Komentāra teksts, vēstules teksts | Viens lauks «Atbilde» |
| «Ģenerēt ar AI», «✨ Flash» | Viena poga «Ģenerēt» |
| Flash piezīmes, Flash / Pro | «···» -> «Ģenerēt ar norādēm» |
| «No signāliem», «Atjaunot no sagatavēm» | Turpat: «No signāliem, bez AI» |
| Brīdinājums par km, datumu, avotu | Zem teksta |
| «Priekšskatīt», «Nosūtīt klientam», «Apstiprināt un nosūtīt», «Nosūtīt e-pastu» | «Sūtīt» ar priekšskatu |
| «Nosūtīt vēlreiz» | Nosūtītā vērtējuma apakšā |
| Automātikas soļi, «Atkārtot» | «Avoti un pārējais» -> «Automātika»; ja datu nav, «Mēģināt vēlreiz» uzreiz redzams |
| Sarkanie karogi un pretrunas | Signāli |
| Atkārtots VIN, «Pārnest datus» | «VIN jau pārbaudīts» |
| Mūsu arhīvs | Rinda «Mūsu arhīvs» |
| «Ātrā pārbaude ↗», «Atjaunot visus avotus» | Grupas «Avoti» apakšā un zem tās |
| Avotu kartītes, «Detaļas», ↗, «Mēģināt vēlreiz» | Rinda katram avotam, detaļas lapā no apakšas |
| «Bez datiem», ziemeļvalstu meklēšanas saites | «Bez datiem», katram «Ielasīt vēlreiz» un «Atvērt avotu» |
| LTAB «Nav zaudējumu» / «Ir zaudējumi» | Avots LTAB |
| Izsoļu foto skaits, CheckCar.vin imports | «Izsoļu foto» |
| Foto klientam: pievienot, noņemt | «Foto klientam» |
| Vēsture | «Vēsture» |

## Kas jāņem vērā, ieviešot

- «Sludinājums izņemts» tagad netiek noteikts. Maketā ir arī ar roku («···»); automātiskai noteikšanai vajag jaunu pārbaudi.
- Viens kontakts pieteikumu var iesūtīt reizi 7 dienās, tāpēc izņemta sludinājuma teksts lūdz atbildēt uz ziņu, nevis aizpildīt formu vēlreiz.
- Pēc WhatsApp sūtīšanas teksts un kanāls jāsaglabā pie vērtējuma. Tagad to dara tikai e-pasts.
- Adminā paliek iekšējais 24 h termiņš (push, rīta kopsavilkums). Maketā rāda tikai, cik ilgi klients gaida.
- E-pasta šablonā aiz noslēguma ir vēl viens aicinājums ar saiti. Maketā atstāts tikai noslēgums, lai AUDITU nepiedāvātu divreiz pēc kārtas.
- Īsie atbilžu teikumi ir paraugi; «Teikumi» un noslēgums ir esošie teksti bez izmaiņām.

## Pārbaude

`node docs/maketi/atrie-vertejumi/parbaude.mjs` - 320, 390, 1280 px, gaišs un tumšs: visi skati un lapas no apakšas, 44 px, 16 px lauki, sāniska ritināšana, sticky, krāsains teksts, ceļš līdz sūtīšanai, aizsargi, atsaukšana.
Pārbaudīts Chromium, uz īsta iPhone nav pārbaudīts.

## Attēli

`pirms-*`, `pirms-garums-390`, `pec-*`, `stavokli-390-*`, `lapas-390`, `varianti-390`.
