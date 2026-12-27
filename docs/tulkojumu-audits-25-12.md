# Tulkojumu audits 25.12 - atradumi īpašniekam

Nav labots (juridiskie, latviešu drukas kļūdas, strīdīgie termini A/B). Labojumi ir PR aprakstā.

## legal-findings

### EN

| Fails | Atsl�-ga | Probl�-ma | Ierosinājums |
|---|---|---|---|
| messages/en/legal.json | Legal.termsSections[1].body (2.1) | «subjective expert opinion» - vārds «expert» apraksta PROVIN v�-rt�-jumu (likums 2). Atruna, bet formul�-jums pozicion�- PROVIN kā ekspertu. | «subjective assessment» / «subjective opinion» |
| messages/en/legal.json | Legal.termsSections[1].body (2.1.A) | «PROVIN expert analysis or consultation» | «PROVIN analysis or consultation» |
| messages/en/legal.json | Legal.termsSections[2].body (3.5) | «personalized expert opinion» | «personalised analytical opinion» (3.2 jau lieto «analytical opinion») |
| messages/en/legal.json | Legal.termsSections[*] | Pareizrakstība: «authorization/authorize» (1.2, 3.5, Customer authorization) pret «unauthorised», «licence», «authorisation» citos failos (britu variants) | vienot ar britu: «authorisation/authorise» |
| messages/en/legal.json | Legal.sections[*] pret Legal.termsSections[*] | «e-mail» (privātuma politikā) pret «email» (noteikumos un visā vietn�-) | vienot: «email» |
| messages/en/legal.json | Legal.sections[5].body, Legal.termsSections[2].body (3.4.2, 3.4.4) | Avotu zīmoli (carVertical, autoDNA, Cebia, Carfax) nosaukti kā piem�-ri. Noteikumos tas ir apzināts («examples, not a commitment»), bet likums 6 par piedāvājuma tekstiem - uzmanībai | atstāt, ja juristi apstiprinājuši; LV avotā tas pats |
| messages/en/legal.json | Legal.termsSections[1].body (2.1.A) | Teksta iekšā palicis tehnisks mājiens «(hero: "DEALER DATA")» - klientam nesaprotams | izņemt iekavas |

### DE

| fails | atsl�-ga | probl�-ma | ierosinājums |
|---|---|---|---|
| messages/de/legal.json | Legal.termsSections[1].body (2.1, 2. rindkopa) | "subjektive Expertenmeinung" - vārds "eksperts" kā apraksts par PROVIN (likums 2) | "subjektive fachliche Einschätzung" (pārbaudīt pret LV avotu) |
| messages/de/legal.json | Legal.termsSections[1].body (2.1.A) | "keine PROVIN-Expertenanalyse" | "keine PROVIN-Fachanalyse" / "keine Analyse durch PROVIN" |
| messages/de/legal.json | Legal.termsSections[1].body (2.1.A) | iekš�-jais atlieku teksts: `(Hero: --�HÄNDLERDATEN--�)` lasītājam nesaprotams | "(auf der Website --�HÄNDLERDATEN--�)" vai izmest iekavas |
| messages/de/legal.json | Legal.termsSections[2].body (3.5) | "personalisierte Expertenstellungnahme" (likums 2) | "personalisierte fachliche Stellungnahme" |
| messages/de/legal.json | Legal.termsSections[2].body (3.4.2, 3.4.4) un Legal.sections[5].body | carVertical, autoDNA, Cebia, Carfax nosaukti kā piem�-ri; juridiskajā tekstā pieļaujams kā datu apstrādātāju saraksts, bet 3.4.2 ir pasūtījuma satura apraksts (likums 6) | izlemj jurists; skat. de-disputed.md punktu 1 |
| messages/de/legal.json | Legal.termsLead | atsauc�-s "Ziffern 5 und 11" un citur "Ziffer/Abschnitt" jaukti (partnerTerms: "Abschnitt 3.4 der Nutzungsbedingungen") | vienot uz "Ziffer" vai "Abschnitt" (stila jautājums) |
| messages/de/legal.json | Legal.termsSections[0].body (1.3) | "sollte er die Leistung nicht bestellen" skan kā ieteikums, nevis noteikums | "so darf er die Leistung nicht bestellen" |

### RU

| Fails | Atsl�-ga / vieta | Probl�-ma | Ierosinājums |
|---|---|---|---|
| messages/ru/legal.json | rinda 65 (noteikumu sadaļa par v�-rt�-jumu), frāze «Оценка PROVIN является субъективным мнением экспе�-та» | Vārds «экспе�-т» apraksta PROVIN v�-rt�-jumu (likums 2). Šis nav atruna «nav ekspertīze». | «...является субъективной оценкой PROVIN» (bez «экспе�-та»). Salīdzināt ar LV avotu. |
| messages/ru/legal.json | rinda 65, frāze «Этот п�-одукт не включает экспе�-тный анализ PROVIN и консультацию» | «экспе�-тный анализ» kā PROVIN analīzes apraksts (likums 2). | «...не включает анализ PROVIN и консультацию». |
| messages/ru/legal.json | rindas 30 un 69 (3.4.2) | Avotu zīmoli carVertical, autoDNA nosaukti kā tipisks komplekts. Juridiskajā tekstā varbūt pieļaujams (apraksta datu apstrādātājus), bet likums 6 attiecas uz piedāvājuma tekstu. | Pārbaudīt ar Nilu, vai juridiskajā tekstā zīmoli ir jāsaglabā (GDPR saņ�-m�-ju saraksts). |

## lv-typos

### EN

Nejauši nepamanīju nevienu. (Lasīti tikai EN ieraksti; LV virknes redz�-tas kā atsl�-gas, kļūdu nav.)

### DE

| fails | atsl�-ga | kļūda |
|---|---|---|
| lib/csdd-ta-defects-i18n.ts | LV atsl�-gas "Stāvbremzes bremz�-šanas efektivitāte pietiekoša - riteņi tiek nobloķ�-ti bremžu stendā." un "Stāvbremzes efektivitāte pietiekoša." | "pietiekoša" -> "pietiekama" (CSDD katalogs gan to tā raksta; ja atsl�-gas jāatbilst avotam, neaiztikt) |

### RU

Pārlūkoto latviešu atsl�-gu (STATIC_TRANSLATIONS, TERMS, CSDD defektu, izsoļu kartīšu, client-link, order-upsell) un messages/lv/faq.json, partner.json fragmentu starpā skaidru drukas kļūdu neatradu.

## disputed

### EN

1. **«PROVIN AUDIT» pret «PROVIN AUDITS»** (EN teksti).
   - Konteksts: lib/messages/localized-templates.ts (EN bloki: dealerToAudit*, miniToAudit*, auditsTip*, offerLead, ~20 vietas) un lib/email/html-templates.ts OFFER_COPY.en («PROVIN AUDIT for this car», «Order PROVIN AUDIT», «In the AUDIT we will check them»). Visur citur EN produkts ir «PROVIN AUDITS» (vietne, messages/en, report-ready, audits-send).
   - A: atstāt «PROVIN AUDIT» (LV galotnes «AUDITU/AUDIT�-» tulkots kā vienskaitlis; RU un DE tāpat).
   - B: visur «PROVIN AUDITS» (produkta nosaukums nemainīgs).
   - Ieteikums: B (zīmola nosaukums nedrīkst mainīties). Jāpārbauda arī RU/DE bloki un template-parity snapshot.
2. **Avotu zīmoli piedāvājuma tekstos** (likums 6).
   - lib/messages/localized-templates.ts EN miniToAudit: «-�- carVertical, AutoDNA and country-of-origin registry data» (LV, RU, DE tāpat; template-parity snapshot to fiks�-).
   - messages/en/faq.json: «mini-vs-audits» («for example carVertical, autoDNA or Cebia») un «audits-paid-reports» («A typical set is carVertical, autoDNA...») - LV avotā tas pats.
   - messages/en/partner.json: walletProductBusinessDesc, bizLineDb, landingPacks[0].items[0] (B2B zona) - LV tas pats.
   - A: atstāt (publiski jau nosaukti, noteikumi 3.4.2 to atļauj kā piem�-rus). B: aizstāt ar «several paid international vehicle history databases».
   - Ieteikums: B e-pasta piedāvājumā un FAQ; B2B zonā atstāt. Jāmaina visās 4 valodās reiz�-.
3. **STATIC_TRANSLATIONS «iesp�-jama odometra korekcija» / «Nobraukuma kritums - iesp�-jama odometra korekcija»** (lib/client-report-i18n.ts).
   - EN pašlaik: «possible odometer rollback».
   - A: «possible odometer rollback» (skaidrs, bet skarbāks par LV «korekcija»). B: «possible odometer correction».
   - Ieteikums: A (kritums ir liela atšķirība, «correction» angliski skan kā oficiāls labojums); likums 3 piem�-rojams tikai sīkām starpībām.
4. **«Starpība» -�� «Change»** (lib/client-report-i18n.ts, nobraukuma tabulas kolonna). A: «Change», B: «Difference». Ieteikums: «Difference» (kolonna rāda starpību pret iepriekš�-jo rādījumu), bet neskaidrība neliela.
5. **«Odometer reading» pret «Mileage»** - atskait�- paral�-li: «Odometrs (km)» = «Odometer reading (km)», «Nobraukums» = «Mileage». Atsauces termins ir mileage; bet «odometrs» LV avotā atsevišķs vārds, tāp�-c atstāts.

### DE

1. Avotu zīmoli piedāvājumu/pasūtījuma tekstā (īpašais likums 6). Zīmoli ir jau latviešu avotā, tāp�-c DE tos atkārto; ieteikums: labot visās valodās kopā (piem. "kostenpflichtige Historienquellen" / "mehrere kostenpflichtige Historienquellen").
   - messages/de/faq.json, ieraksti `mini-vs-audits` ("carVertical, autoDNA oder Cebia") un `audits-paid-reports` ("carVertical, autoDNA und die Servicedaten")
   - messages/de/partner.json: `bizLineDb`, `walletProductBusinessDesc`, `landingPacks[0].items[0]`
   - lib/messages/localized-templates.ts rinda 633 ("-�- Daten von carVertical, AutoDNA und aus den Registern des Herkunftslandes"); LV avots lib/email/mini-to-audits-approved-text.ts rinda 18
   - A: atstāt (avots LV tāds pats, tas ir apstiprināts teksts). B: aizstāt ar vispārīgu formul�-jumu visās valodās. Ieteikums: B (likums 6 ir skaidrs).

2. FIN vs VIN. DE e-pastu šablonos (lib/messages/localized-templates.ts, lib/review-ask.ts, lib/b2b-wallet-refund-email.ts, lib/home-hero-v6-copy.ts, messages/de/meta.json `offerDealerDesc`) lietots "FIN" (vāciski oficiālais termins; tests lib/email/remaining-emails-i18n.test.ts un review-ask.test.ts to prasa), bet messages/de/*.json un PDF visur "VIN" (briefs: VIN nemainīt). 
   - A: atstāt "FIN" e-pastos (dabiski vācu lasītājam, "FIN (VIN)" jau ir client-link-i18n). B: visur "VIN". Ieteikums: A, bet vismaz rindā `{{#vin}}FIN: {{vin}}` neko nemainīt; ja v�-las vienotību, tad "FIN (VIN)" pirmajā piemin�-šanā.

3. "Norakstīts / Norakstīšana" (lib/client-report-lv-terms-i18n.ts rindas 231, 245-246, 274: "Verschrottung", "Als verschrottet gemeldet", "Verschrottet").
   - A: atstāt (Verschrottung = nodots metāllūžņos). B: "Abschreibung / Totalschaden gemeldet" (norakstīšana apdrošināšanā = write-off, nevis fiziska utilizācija; "verschrottet" var nozīm�-t ko vairāk nekā avots).
   - Ieteikums: B ("Als Totalschaden/abgeschrieben gemeldet"), jo "Verschrottet" apgalvo faktisku utilizāciju.

4. "iesp�-jama odometra korekcija" -> DE "mögliche Tachomanipulation" (lib/client-report-i18n.ts, atsl�-gas "Nobraukuma kritums - iesp�-jama odometra korekcija", "iesp�-jama odometra korekcija"; kā arī "Es handelt sich nicht um eine Tachomanipulation"). LV saka "korekcija", DE saka "Manipulation" (stiprāks vārds, tuvāks "viltošanai", likums 3).
   - A: atstāt. B: "mögliche Korrektur des Kilometerstands" / "mögliche Abweichung beim Kilometerstand". Ieteikums: B (nav "Manipulation" bez pārliecības).

5. "Kilometerstand" vs "Laufleistung" (nobraukums). Rādījums/ieraksts = Kilometerstand (vairākums), gadu summa un "Eigentümer und Laufleistung" = Laufleistung. Vācu valodā abi pareizi dažādās nozīm�-s, atstāju. Vienīgā neveiklība: lv-terms-i18n "Nobraukums" => "Laufleistung" (rinda 229) pret client-report-i18n "Nobraukums" => "Kilometerstand". A: atstāt, B: vienot uz "Kilometerstand". Ieteikums: A.

6. Tehniskā apskate: messages/de saka "technische Prüfungen" (home-feature-breakdown, test-pricing), PDF vārdnīcās "Hauptuntersuchung/HU". Atsauces termins briefā ir Hauptuntersuchung. Labots tikai "Tehniskā apskate" PDF vārdnīcā; "Historie der technischen Prüfungen" (vietn�- un client-report-i18n 726) atstāts. A: atstāt, B: visur "Hauptuntersuchungen". Ieteikums: B p�-c iesp�-jas.

7. messages/de/partner.json `landingFaq[4]` saka "24-72 Stunden" (B2B Business), bet `walletProductBusinessTag` un `walletProductProTag` = "12-24h" (LV avotā tāpat). Brief: 12-24h pieder B2B Business, neaiztikt. Tikai pieminu pretrunu.

### RU

## 1. «Вы/Вас/Ваш» ar lielo burtu e-pastos
- Kur: lib/messages/localized-templates.ts (~30 vietas), lib/messages/audits-send-template-defs.ts (rindas 114-128), lib/email/client-email-contact.ts (rindas 19, 30, 41), lib/email/client-lang-email-copy.ts (rinda 102). Testi to prasa: lib/email/email-i18n-audit.test.ts rinda 66-68 («Заказанные Вами»).
- A: atstāt lielo burtu «Вы» e-pastos un WhatsApp (krievu korespondences etiķete, vairākums e-pastu failos, testi to nostiprina).
- B: visur mazais «вы» (briefa noteikums; tā jau ir mājaslapā messages/ru, PDF un lib/email/auction-archive-email-i18n.ts, lib/email/html-templates.ts rinda 508).
- Ieteikums: A e-pastiem, bet vienādot auction-archive-email-i18n.ts un html-templates.ts ar to (tagad vienā e-pastu komplektā sajaukti abi). Ja Nils grib B, jāmaina arī testi.

## 2. Avotu zīmoli piedāvājuma tekstā (likums 6)
- Kur: messages/ru/faq.json (id audits-paid-reports: «Типичный набо�-: carVertical, autoDNA...», arī mini-vs-audits «нап�-име�-, carVertical, autoDNA или Cebia»); messages/ru/partner.json (bizLineDb: «autoDNA, carVertical, междуна�-одные �-еест�-ы»; walletProductBusinessDesc: «carVertical, AutoDNA»; landingPacks[0].items[0]: «carVertical, autoDNA, �-еест�-ы ст�-аны п�-оисхождения»). LV avots (messages/lv/faq.json rinda 20 un 25, partner.json rinda 140) satur to pašu.
- A: atstāt (FAQ un B2B apraksts nosauc datu avotus, tas ir informatīvi).
- B: aizstāt ar «платные отчёты об исто�-ии автомobиля» (bez zīmoliem), sākot ar LV avotu.
- Ieteikums: B, ja likums 6 attiecas arī uz FAQ/B2B lapu. Vispirms jālabo LV avots. E-pasta šablonā miniToAudit RU labots caur patch (EN/DE rindas 541 un 633 jālabo EN/DE pārbaudītājiem).

## 3. «Ко�-�-екти�-овка одомет�-а» (likums 3)
- Kur: lib/client-report-i18n.ts rindas 65 un 70: «Падение п�-обега - возможная ко�-�-екти�-овка одомет�-а» (LV avots: «iesp�-jama odometra korekcija», EN: «rollback»).
- A: atstāt (krievu «ко�-�-екти�-овка п�-обега» ir ierasts termins ar krāpšanas nozīmi, un teksts parādās tikai iev�-rojamam kritumam).
- B: aizstāt ar «возможное �-асхождение показаний одомет�-а» (neitrālāk, ja kritums neliels).
- Ieteikums: A, ja šis teksts tiek rādīts tikai lieliem kritumiem; citādi B. Jāpārbauda, vai kods izv�-las šo frāzi arī sīkām atšķirībām.

## 4. «Sold» tulkojums
- Kur: lib/auction-terms-i18n.ts «П�-одан / Не п�-одан» pret lib/client-report-lv-terms-i18n.ts «Pārdots => П�-одано / Nav pārdots => Не п�-одано».
- A: «П�-одан» (auto - vīriešu dzimte). B: «П�-одано» (neitrāls).
- Ieteikums: «П�-одан / Не п�-одан» abiem (runa par auto), bet ietekme maza.

## 5. Termiņš B2B (12-24 ч pret 24-72 ч)
- Kur: messages/ru/partner.json walletProductBusinessTag/ProTag «12-24 ч», bet landingFaq «24-72 часов» (rinda ~437). Likums 8 saka, ka 12-24h pieder B2B Business un to neaiztikt; tom�-r tajā pašā lapā landingFaq min 24-72 h.
- Ieteikums: pārbaudīt ar Nilu, kuram produktam kāds termiņš.

## 6. «Заключение» kā «Kopsavilkums»
- Kur: lib/client-report-i18n.ts «3. Kopsavilkums => 3. Заключение» un «Kopsavilkums => Заключение».
- A: «Заключение» (ierasts atskaišu sadaļas nosaukums, bet var izklausīties kā «sl�-dziens/verdikts», kas ir tuvu likumam 1). B: «Итог» vai «Резюме».
- Ieteikums: B «Резюме», lai neizklausās p�-c verdikta; stila jautājums.
