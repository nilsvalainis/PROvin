# Priekšskats pirms apmaksas - avotu izpēte (23.12.2026)

Nila prasība (25.11., 26.11.): klients ievada VIN un pirms apmaksas redz, kas par šo auto jau ir atrasts. Tikai par KONKRĒTO auto, bez prognozēm.

**Kā izpētīts.** Tikai no koda un dokumentiem šajā repo. Neviens dzīvs pieprasījums avotiem nav sūtīts, un avotu lietošanas noteikumi internetā nav lasīti. Kur repo atbildes nav, rakstīts «nav zināms».

## Secinājums

1. **Šodien publiski un bez maksas drīkst rādīt tikai mūsu pašu izsoļu arhīvu** (skaits no tā jau ir redzams `/vin-dekoders`). Vai tajā ir daudz auto, nav pārbaudīts: 17.11. tajā bija 1 VIN (`docs/thecarapi-atskaite-17-11.md`).
2. Tāpēc, ieslēdzot tūlīt, lielākā daļa klientu, visticamāk, redzētu «Bezmaksas avotos ierakstu nav». Tas pārdošanai nepalīdz.
3. AutoDNA un CARFAX līdzīgu skatu dod tikai AutoDNA, CARFAX.eu, CarVertical vai TheCarApi skaiti. Tiem vajag piegādātāja rakstisku atļauju.
4. CARFAX.eu tiešsaistē neder arī ar atļauju: atbilde caur releju ilgst 25-130 s, bet mūsu limits ir 6 s.

## Avoti, kas dod ierakstus konkrētam VIN

| Avots | Ko dod par VIN | Laiks | Uzticamība, Cloudflare / captcha | Cena par pieprasījumu | Licence publiskai rādīšanai (kas zināms repo) | Ieteikums |
|---|---|---|---|---|---|---|
| Mūsu izsoļu arhīvs (`vin_memory`: Autobid, Openlane, eCarsTrade, Auto1) | Nobraukuma un izsoļu ierakstu skaits, gadi. Foto nav | Viens Blob lasījums; nav izmērīts | Laba, captcha nav | 0 € | Kopējo skaitu jau rādām `/vin-dekoders`. Autobid un Openlane noteikumi par ielogotiem datiem nav zināmi | **Drīkst publiski** (tikai skaits) |
| esyn.dk (Dānijas apskates) | Apskašu un nobraukuma ierakstu skaits, gadi | 2 pieprasījumi pa ne vairāk kā 12 s | 17.11. 3 VIN pareizi, captcha nav | 0 € | Nav zināms | **Pēc jautājuma.** Adapteris gatavs, izslēgts |
| Digital Servicebook | Servisa ierakstu skaits | Līdz 3 pieprasījumiem | Captcha nav. Modeli nosaka pēc VIN sākuma, tāpēc der tikai skaits > 0 | 0 € | Nav zināms | **Pēc jautājuma.** Adapteris gatavs, izslēgts |
| Čehijas reģistrs (`cz_rsv`) | Reģistrācija, īpašnieku skaits, apskates termiņš. Ierakstu skaita nav | 1 pieprasījums | Oficiāls API, 27 pieprasījumi minūtē | 0 €, vajag atslēgu | Nav zināms | **Pēc jautājuma**, vērtība maza |
| AutoDNA priekšpārbaude (publiskā lapa) | Ierakstu skaits sadaļās un arhīva foto skaits. Tuvākais Nila paraugam | Gatava lapa ap 0,5 MB; jauns VIN līdz ~36 s | Jaunam VIN vajag Turnstile (~0,001 $) | 0 € gatavai lapai | Nav zināms | **Pēc jautājuma. Jautāt pirmajiem** |
| CARFAX.eu record-check | Ieraksti kopā un pa valstīm, nobraukums, apskates, serviss | **25-130 s** | Tikai caur releja Chrome un captcha risinātāju | Captcha risinātāja maksa | Nav zināms | **Pēc jautājuma**, un tikai ar oficiālu API |
| CarVertical | Repo ir tikai atskaites pirkums, bezmaksas skaita nav | - | - | Maksas atskaite | Nav zināms | **Pēc jautājuma** (vai ir priekšpārbaudes API) |
| TheCarApi | Izsoles, foto, bojājumi, nobraukums | Līdz 45 s; no keša ātri | API atslēga | Abonements; katrs jauns VIN tērē limitu | Nav zināms. 17.11. dati bija 4 no 80 pasūtījumiem | **Pēc jautājuma.** Tā ieraksti arhīvā priekšskatam ir izslēgti |
| OneAuto (dīlera dati) | Servisa vēsture | Nav vērtēts | API | Maksas | Licences 9. p.: RU/BY klientiem aizliegts. Par publisku skaitu nav zināms | **Nē** |
| CSDD API | Tehniskie dati. Nobraukuma un apskašu vēstures skaita šajā metodē nav | Limits 12 s | VPN + relejs | Līgums: 10 000 ierakstu mēnesī | Līguma 3.1.3. p. publiska bezmaksas rādīšana tieši nav atļauta (Andris 27.10.); Nils 27.10. teica, ka atļauta | **Nē**: skaita nav, un līgums ir strīdīgs |
| autoistorija.lt | Ierakstu skaits sadaļās | Limits 10 s | Cloudflare dažreiz bloķē | 0 € | **Noteikumi aizliedz kopēt saturu bez atļaujas** (`parse-autoistorija.ts`) | **Nē** bez rakstiskas atļaujas |
| Copart / IAAI (JoJ API) | ASV izsoles, foto | API | Labi | 0,50 $ | Copart ir izslēgts (CLAUDE.md) | **Nē** |
| stat.vin, bid.cars, bidfax, poctra, plc.auction, CheckCar | Izsoļu foto | Tikai pārlūkā vai releja Chrome | Cloudflare, datu centra IP bloķē | 0 € | Nav zināms | **Nē**, nav tehniski iespējams 6 s |
| mnt.ee, lkf.ee, car.info, nummerplade, Car-Pass | Reģistri, atlīdzības, atsaukumi | 45-105 s limiti | Captcha, relejs, proxy | Captcha maksa | Nav zināms | **Nē**, par lēnu |
| tjekbil.dk | Dānijas reģistra dati, ne ierakstu skaits | Nav izmērīts | Laba | 0 € | Nav zināms | **Nē**, skaita nav |
| RDW (NL), DVSA MOT (UK) | Apskates, nobraukums | Nav izmērīts | Oficiāli API | 0 € | Nav zināms | **Nē**: vajag numurzīmi, klients dod VIN |
| NHTSA atsaukumi un sūdzības, ES Safety Gate | Atsaukumi pēc markas, modeļa un gada | Nav izmērīts | Laba | 0 € | Nav zināms | **Nē**: tas ir par modeli, ne par konkrēto auto |

## Ko priekšskats nekad nerāda

- VIN, numurzīmes, īpašnieku datus, precīzus datumus un vērtības. Serveris tos neizsūta, tāpēc arī pelēkajā joslā nekas nav paslēpts.
- Avotu nosaukumus.
- Ka šo auto jau kāds pasūtījis vai vērtējis: arhīva avoti `order`, `quick_eval` un `logistics` ir izslēgti. **Piezīme:** `/vin-dekoders` kopskaitā tie šobrīd tiek skaitīti. Šajā PR tas nav mainīts.
- Nulli avotam, kas neatbildēja. «Ierakstu nav» parādās tikai tad, ja atbildēja visi ieslēgtie avoti.
- Summas no vairākiem avotiem. Viens notikums var būt vairākos avotos, tāpēc rādām lielāko skaitu.

## Aizsardzība

- Karogs `NEXT_PUBLIC_VIN_PREVIEW` (noklusējumā izslēgts). `?priekšskats` strādā tikai ar admin sesiju.
- Limiti: 8 pieprasījumi 10 minūtēs un 25 dienā no IP; 1 000 jauni VIN dienā kopā. Bez Redis skaitītājs ir katrā servera instancē atsevišķi, tad griesti ir aptuveni.
- Kešs pēc VIN: 6 h instances atmiņā. Nepilnu rezultātu nekešo.
- VIN iet POST ķermenī, nevis adresē, un žurnālā to neraksta.

## Kā ieslēgt avotu pēc atļaujas

`lib/vin-preview-sources.ts`: esošam avotam `permission: "ask"` nomaina uz `"public"`; AutoDNA vispirms jāpievieno adapteris, kas nerisina maksas captcha.

Jautājums piegādātājam: «Vai drīkstam savā mājaslapā pirms pirkuma rādīt, cik jūsu ierakstu un foto ir par ievadīto VIN (tikai skaitu un veidu), un vai tam ir API?»
