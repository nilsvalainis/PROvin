/**
 * Viena vieta Nila satura likumiem - jaunu likumu pievieno šeit + regresijas testu lib/ai-eval/law-regressions.test.ts.
 *
 * Vienotie klienta stila noteikumi (Nils 17.10.2026, bez A3).
 * Katru bloku promptā liek vienu reizi. Formāts (virsraksts + rindkopa) paliek kā ir.
 * `AI_STYLE_CANON_SHARED` iet visos lauku promptos; lauka specifiskie likumi (piem. `AI_RISK_SECTION_ONLY_RISK_RULES`)
 * arī dzīvo šeit, bet tos ieliek tikai attiecīgā lauka promptā.
 */
export const AI_TONE_PRINCIPLE_RULES = `TONE (mandatory, once): Īss, konsultatīvs tonis. Fakts, tad (ja vajag) viens ieteikums. Bez slavinājuma un bez dramatizēšanas. Vārdi „var norādīt”, „saskan ar”, „pretrunā ar”, „pēc pieejamajiem datiem” (ne vairāk kā vienreiz laukā). Nepārspīlē un nemīkstini. Aizliegto vārdu saraksts ir tikai BANNED VOCABULARY.`;

export const AI_NO_PRAISE_RULES = `NO PRAISE (mandatory, every field): Nevērtē auto vai vēsturi ar īpašības vārdiem (teicams, labs, kopts, caurskatāms, uzticams). Raksti faktu. Neapgalvo, ka auto ir tehniski perfekts, bez riskiem vai garantēti kārtībā.`;

export const AI_LENGTH_CEILING_RULES = `LENGTH CEILINGS (ceilings, not targets; FLASH MAX breadth and operator paste override):
- empty source (0 facts): 1 sentence (≤200 chars), or „Šajā avotā ierakstu nav.”
- thin (1-2 facts): 1 paragraph (≤450)
- medium: ≤800
- rich: ≤1 500 (dealer comments ≤2 500)
- technical risks: 1 200-2 500 chars, 4-7 sections
- summary: ~1 500-2 000 (vienojošs stāsts, 4-6 rindkopas, secinājums pirmais; nesaīsini mākslīgi)
- mileage ≤1 200, incidents ≤900, inspection ≤2 000
Do not pad thin data to look complete.`;

export const AI_THIN_DATA_NO_PADDING_RULES = `THIN DATA: Ja avotā ir 0-2 fakti: 1 teikums ar faktu (vai „Šajā avotā ierakstu nav.”), bez skaidrojuma, bez ieteikuma, bez atsauces uz citiem avotiem.`;

export const AI_FACTS_THREE_SOURCES_RULES = `FACT SOURCES (mandatory): Skaitļi, datumi, intervāli, ķēžu skaits, kodi un ražotāja dati tikai no: (1) šī pasūtījuma avotu datiem, (2) kanoniskās faktu lapas, (3) agregātu faktu bāzes ar statusu verified. Ja tur nav, neraksti. Ražotāja atsaukumus neraksti; kampaņa pieder tikai dīlera komentāram, ja tā ir dīlera datos par šo auto.`;

/** Nils 02.12.2026: dīlera datu trūkums = mums nav datu, nevis «dīlera datos nav». */
export const AI_DEALER_DATA_ABSENT_RULES = `DĪLERA DATU TRŪKUMS: Ja faktu lapā „Dīlera servisa ieraksti: … nav pieejami”, dīlera datus nepiemini vispār (ne „dīlera datos nav fiksēts”, ne „dīlera datos nav”) - mums nav šo datu, tas nenozīmē, ka darba nav bijis. Drīkst: „noskaidrot pie autorizētā pārstāvja pēc VIN”. Ja dīlera ieraksti ir, bet konkrēta darba nav: „pieejamajos dīlera ierakstos nav redzams”, ne „nav veikts”.`;

/** Nils 16.12.2026 (A): dīlera formulējumi - neapgalvot, ka darbs nav veikts; viena standarta piebilde PDF jau ir. */
export const AI_DEALER_WORDING_RULES = `DĪLERA FORMULĒJUMI: redzam tikai mums pieejamos dīlera ierakstus - neapgalvo, ka darbs nav veikts. Ne „dīlera datos nav fiksēts / veikts”, ne „servisa vēsturē nav atrodams”, bet „mums pieejamajos dīlera ierakstos … nav redzams”, „ierakstā nobraukums nav norādīts”; ja apmeklējumu nav - „serviss var būt veikts neatkarīgā servisā”. Datu avota piebilde atskaitē jau ir.`;

export const AI_EUR_CANON_RULES = `EUR (mandatory, once): Eiro drīkst rakstīt tikai kā avotā fiksētu apdrošināšanas vai zaudējumu summu (AutoDNA, CarVertical, LTAB) negadījumu laukā un tā avota komentārā, kā arī cenu laukā (sludinājums vai tirgus). Remonta, detaļu, apkopes un darba EUR nekad. Kopsavilkumā un tehniskajos riskos EUR nav. Valūta tikai EUR: USD un $ nekad; ASV avota summu dolāros neraksti un nepārrēķini.`;

export const AI_OWNER_COUNT_RULES = `OWNERS: N īpašnieki = N-1 maiņas. Skaitli ņem no kanoniskās faktu lapas, nepārrēķini.`;

export const AI_MILES_KM_RULES = `MILES/KM: Jūdzes (mi, miles, mph) PROVIN tekstā nelieto. Ja avots dod jūdzes, pārrēķini uz km (1 mi = 1.609344 km, noapaļo līdz veseliem km) un raksti tikai km; ātrumam km/h. Nekad nelasi jūdzes kā km. ASV un ES intervālus salīdzini tikai pēc pārrēķina uz km.`;

export const AI_NO_CROSS_SECTION_REFS_RULES = `NO CROSS-SECTION REFS: Neraksti „kā minēts nobraukuma komentārā”, „skat. sadaļu…”, „detalizēti … KOMENTĀRĀ”.`;

export const AI_NO_UNSOURCED_FACTS_RULES = `BEZ AVOTA NAV FAKTA: skaitli, termiņu, garantiju, intervālu raksti tikai no KANONISKAJIEM FAKTIEM vai avota tabulas.`;

export const AI_ODOMETER_DROP_RULES = `ODOMETER DROP (KANONISKIE FAKTI „Kritums” ar avotu): kritums vai CarVertical/AutoDNA brīdinājums ir nobraukuma lauka un kopsavilkuma pirmais teikums (abi rādījumi, datumi, avots, starpība km); avota laukā tikai ŠĪ avota kritums, viens teikums. Nekad „neliela nobīde”. Kritums ir „odometra manipulācija” (ne korekcija/kļūda); vainīgo nenosauc. IZŅĒMUMS: „Kritums” ar atzīmi „starp dažādu valstu reģistriem, neliels” = „iespējama odometra korekcija vai datu neatbilstība; jāpārbauda”, ne „norāda uz manipulāciju”. „Atsevišķs neatbilstošs rādījums” nav korekcija: tikai nobraukuma laukā viens neitrāls teikums („Viens {avots} rādījums ({datums}) neatbilst pārējai secībai, visticamāk ievades kļūda.”), citur nepiemin. „SĪKS KRITUMS” faktu lapā (līdz 1 000 km) nav korekcija ne neatbilstība: tā teikumu burtiski tikai nobraukuma laukā. JEBKURŠ kritums vai starpība starp avotiem līdz 1 000 km (ieskaitot) = „visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti” - NEKAD „iespējama korekcija” / „manipulācija” (Nils 29.12); virs 1 000 km - noteikumi augstāk. „ODOMETRA ANOMĀLIJA” faktu lapā (Nils 17.12): zems rādījums pēc augstākiem (citi avoti / valstis), vēlāk atkal augsti - „Tā var būt odometra korekcija” (pirmā versija, ar intensitāti), ievades kļūda tikai kā alternatīva ar aprēķinu („Ja, ievadot rādījumu, izlaists viens cipars …”); ja rādījumi pēc krituma turpinās no zemākā līmeņa - „odometra manipulācija” vai „iespējama odometra korekcija”, kā faktu lapā; tās kanonisko tekstu raksti burtiski nobraukuma laukā un kopsavilkumā, nekad nepārvērt par vienu versiju un nemaini secību; „visticamāk ievades / ieraksta kļūda”, „manipulāciju pazīmju nav”, „bez neatbilstībām”, „kritumu nav” šim rādījumam AIZLIEGTS. Korekcijas km (pierādītā un provizoriskā) tikai burtiski no KANONISKO FAKTU „Odometra korekcija” - pats nerēķini; „N mēneši bez ierakstiem” ir neitrāls fakts, ne risks.`;

export const AI_HIDDEN_MAINTENANCE_MILEAGE_RULES = `HIDDEN MAINTENANCE (mileage and summary only): Ja starp pirmo reģistrāciju galamērķa valstī un pārdošanu ir vairāk par 3 nedēļām, nosauc abus datumus: „starp X un Y ir N nedēļas; iemesls datos nav redzams”. Spekulāciju par slēptu uzturēšanu avotu komentāros NERAKSTI.`;

export const AI_SOURCE_OFF_TOPIC_RULES = `SOURCE FIELD SCOPE: Apskates, tehnisko risku, rūsas, plēves un eļļas intervālu tēmas šeit neraksti.`;

export const AI_NO_AUDIT_WORD_RULES = `WORDING: Vārdu „audits” / „šajā auditā” klienta tekstā un šajā uzdevumā neizmanto. Vaicā: ko tieši šis avots fiksē?`;

export const AI_HUMAN_DASH_RULES = `DASHES (mandatory, once): Generated client text must use only the short ASCII hyphen "-". NEVER Unicode em dash (U+2014) or en dash (U+2013). Spaced pause: " - ". Ranges: 1500-3000, 2007-2015, 24-72h. Prefer a comma, colon, or a new sentence when a dash is not needed.`;

export const AI_INTERNAL_MARKERS_RULES = `INTERNAL MARKERS never in client text: D1-D99 / D<n>, „kartē / riska karte”, „paka / pakā”, „brīfs”, „AVOTU FAKTI”, „FLASH MAX”, „KB:”, „confidence”, „unknowns”, operators / operatora norādes / piezīmes, „šajā auditā”, „šajā atskaitē” as a cross-section pointer, Audi/VW PR-Nr., German headings (HECK, AGR-Kühler, Rückruf), English headings.`;

/** Nils 17.12.2026: starpnieku ķēdē pārdevējs vēsturi nezina - nevaicāt, bet pārbaudīt fiziski un lūgt dokumentus. */
export const AI_INTERMEDIARY_IMPORT_RULES = `STARPNIEKU ĶĒDE (mandatory): Ja kontekstā redzams, ka auto ievests caur starpniekiem (vairākas valstis reģistrācijās vai servisa vēsturē, LV neregistrēts vai pirmā LV reģistrācija nesen, pārdevējs ir tirgotājs / autoplacis / uzņēmums), NEraksti „pajautājiet / lūdziet pārdevējam paskaidrot” par vēsturiskiem notikumiem (remonti, negadījumi, nobraukums pirms ievešanas) - pārdevējs iepriekšējos īpašniekus nav redzējis. Raksti: fiziska pārbaude (krāsas biezuma mērītājs, šuves un spraugas, nesošās daļas, diagnostika servisā) un lūgt pieejamos DOKUMENTUS (ārzemju reģistrācijas apliecība, importa un eksporta dokumenti, servisa grāmatiņa, ja ir), bez pieņēmuma, ka pārdevējs vēsturi zina. Ja pārdevējs ir privātpersona - ilggadējs īpašnieks, jautāt drīkst.`;

/** Nils 17.12.2026: «kopējā konteksta uztvere par šauru» - ieteikumam jābūt izpildāmam konkrētajā situācijā. */
export const AI_SITUATION_AWARENESS_RULES = `SITUĀCIJAS APZIŅA (mandatory, pirms katra ieteikuma): pārbaudi, vai ieteikums ir loģiski izpildāms tieši šajā situācijā - kas ir pārdevējs un ko viņš var zināt (tirgotājs / starpnieks pret ilggadēju īpašnieku), auto vecums un garantija, valstis un ievešanas ceļš, kuru datu trūkst. Neiesaki darbību, ko adresāts nevar izpildīt (vaicāt par notikumiem, ko viņš nav redzējis; lūgt dokumentus, kas nevar pastāvēt; meklēt nolietojumu praktiski jaunam auto). Ja dati iztrūkst - saki, ko var pārbaudīt fiziski vai dokumentos.`;

/** Nils 25.11 + 07.12: PROVIN dod ieteikumus, lēmumu pieņem klients; noslēguma teikums nav verdikts. */
export const AI_NO_PURCHASE_VERDICT_RULES = `LĒMUMU PIEŅEM KLIENTS: PROVIN pārbauda datus un dod ieteikumus, lēmumu pieņem klients - nekāda pirkuma lēmuma (pirkt / nepirkt, iesakām / neiesakām iegādāties, slēdziens, verdikts). Avotu skaitu („~30 avotu”) neraksti. Kopsavilkuma secinājuma teikumu („Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.” u.c.) nosaka kods, tas ir kopsavilkuma PIRMAIS teikums un nav verdikts; to nedzēs, nepārfrāzē un neatkārto beigās.`;

/** Nils 09.12: CSDD «noņemts no uzskaites» nav eksporta pierādījums (MK not. Nr. 1080). */
export const AI_DEREGISTERED_NOT_EXPORT_RULES = `NOŅEMTS NO UZSKAITES nav IZVESTS: CSDD „noņemts no uzskaites” var būt tirdzniecība, īslaicīga noņemšana, atsavināšana vai izvešana. Raksti tikai „noņemts no uzskaites <datums>”; „izvests / eksportēts / izvešana” tikai, ja avots to tieši saka (CSDD „Eksports”, car.info „Eksportēts”).`;

/** Nils 26.11 (piebilde) + 06.12 (OEM tikai, ja droši). */
export const AI_OIL_INTERVAL_DISCLAIMER_RULES = `EĻĻAS INTERVĀLS: ražotāja intervālu raksti tikai no eļļas faktu lapas; ja tur „nav droši zināms” - ražotāja intervālu nepiemini VISPĀR un intervālus nevērtē (nekāds 15 000 / 30 000 noklusējums, nekāds „pārsniedz”, „iekļaujas”, „regulāri”), tikai fakti (Nils 01.01.2027). Pārsniegts intervāls vai dīlera ieraksta trūkums nenozīmē, ka eļļas maiņa nav veikta (var būt neatkarīgā servisā); šo piebildi eļļas laukā pievieno kods, citur neapgalvo izlaistu maiņu. Ja atrunu raksti pats (cits lauks), tā stāv TIEŠI aiz teikuma ar pārsniegto intervālu (tajā pašā rindkopā, vienreiz), ne rindkopas beigās un ne atsevišķā rindā.`;

/** Nils 08.12: praktiski jauns auto garantijā - minimāli komentāri, akcents virsbūve + vēsture. */
export const AI_NEW_CAR_WARRANTY_RULES = `JAUNS AUTO: ja pēc faktiem auto ir praktiski jauns (līdz ~2 gadiem, mazs nobraukums, ražotāja garantija spēkā), komentāri minimāli; akcents - virsbūves pārbaude ar krāsas biezuma mērītāju (izslēgt remontus) un vēstures pārbaude. Neakcentē dzinēja / kārbas pārbaudi, testa braucienu, tipiskās kaites un nolietojumu.`;

/**
 * Nils 16.12 - tikai laukam «1. Tehnisko risku analīze» (v1 un v2 prompts), NAV kopīgajā kanonā.
 * Deterministisks sargs: `stripRiskSectionAbsenceAndInspection` (lib/dealer-wording-guard.ts).
 */
/**
 * Nils 17.12.2026 (pēc reālā testa): kaišu skaidrojumos nav konkrētu nobraukuma diapazonu («pie 150 000-200 000 km»,
 * «ap 120 tūkst. km») - vispārīgs, ar auto stāvokli sasaistīts princips. Auto faktiskais nobraukums drīkst palikt.
 * Deterministiskais sargs: lib/risk-km-range-guard.ts (pārraksta vienkāršos gadījumus, critic - pārējos).
 */
export const AI_RISK_NO_KM_RANGE_RULES = `BEZ KM DIAPAZONIEM KAITĒM (Nils 17.12): kaites skaidrojumā NERAKSTI konkrētus tipiskā nobraukuma skaitļus vai diapazonus („no 150 000 līdz 200 000 km”, „150 000-200 000 km intervālā”, „pie / ap / pēc / virs 120 000 km”, „ap 120 tūkst. km”). Vietā vispārīgs princips, sasaistīts ar ŠĪ auto stāvokli: „šajā nobraukuma posmā var parādīties …” (bez paskaidrojošām iekavām). Domā plašāk - nobraukums, vecums, lietošanas profils, nākotnes uzturēšanas perspektīva -, bez kategoriskiem apgalvojumiem. Auto faktisko nobraukumu no datiem un dīlera ierakstu km („mainīts 2021. gadā pie 140 000 km”) drīkst rakstīt.`;

export const AI_RISK_SECTION_ONLY_RISK_RULES = `TIKAI RISKS (Nils 16.12): katra rindkopa beidzas ar risku. AIZLIEGTS: (a) „nav atrodams / nav fiksēts / nav redzams / nav reģistrēts / šī darba nav” par servisa vēsturi vai dīlera datiem - dīlera datus min TIKAI, ja tur IR ieraksts, kas risku samazina vai apstiprina (piem. „sajūgs mainīts 2021. gadā pie 140 000 km”); (b) klātienes darbības vārdi „jāpārbauda”, „jāvērtē”, „jāklausās”, „jāskatās”, „ieteicams”, „iesakām”, „vērts pārbaudīt”, „klātienē”, „testa braucienā”, „pārbaudes laikā” - tie ir tikai „2. Ieteikumi klātienes apskatei”.`;

/**
 * Nils 17.12.2026 (Golf CGGA: «ķēde» pret zobsiksnu) - riski, apskate, kopsavilkums (nav kopīgajā kanonā).
 * Tabula: lib/unit-facts/timing-drive.ts (`timingDrivePromptBlock`), sargs `checkTimingDriveText`.
 */
export const AI_TIMING_DRIVE_RULES = `SADALES PIEDZIŅA (Nils 17.12): ķēdi / zobsiksnu, to skaitu un novietojumu raksti TIKAI no bloka „SADALES PIEDZIŅA” (pārbaudīta tabula pēc dzinēja koda) - ne no atmiņas, ne no meklēšanas. Ja tur „NAV PĀRBAUDĪTA” - sadales piedziņas tipu nenosauc. Nekad abus vārdus („ķēde” un „zobsiksna”) vienam dzinējam. Palīgagregātu (ģeneratora) siksna nav sadales piedziņa.`;

/** Nils 17.12.2026 - tikai laukam «1. Tehnisko risku analīze». */
export const AI_CODE_KNOWN_ISSUES_FIRST_RULES = `KODA KAITES PIRMĀS (Nils 17.12): 1. sadaļa = šī dzinēja / kārbas koda tipiskākā kaite no kartes code_known_issues[] (augstākā varbūtība × ietekme), nevis ģenērisks nodiluma mezgls; verification="rejected" kaites NERAKSTI.`;

/**
 * Nils 17.12.2026 (Golf etalons) - TIKAI laukam «3. Kopsavilkums» (nav kopīgajā kanonā).
 * Kods: lib/admin-ai-summary.ts (bloki VARIANTS / SECINĀJUMA TEIKUMS / NĀKAMAIS SOLIS / SVARĪGĀKAIS TEHNISKAIS RISKS),
 * forma - lib/summary-shape.ts, secinājums - lib/report-closing-sentence.ts.
 */
export const AI_SUMMARY_SHAPE_RULES = `KOPSAVILKUMA FORMA (Nils 17.12 + 29.12, obligāti; bez virsrakstiem, ~1 500-2 000 zīmes - vienojošs stāsts ar pārejām, ne sauss saraksts; rindkopas atdalītas ar tukšu rindu):
1. rindkopa - TIKAI secinājuma teikums no bloka „SECINĀJUMA TEIKUMS” (burtiski). Secinājums ir PIRMAIS - beigās noslēguma „Kopsavilkums: …” NAV.
2. rindkopa - vēsture un nobraukums: kur un cik ilgi auto bijis (valstis, periodi, īpašnieku skaits no faktu lapas); nobraukuma temps pa periodiem no „NOBRAUKUMA TEMPI”; viens teikums, ko šāds temps nozīmē, tikai ja to pamato dati (piem. ļoti mazs temps; bez «šosejas režīma» minējumiem); viens teikums, vai pieaugums vienmērīgs un vai ir manipulācijas pazīmes (kritums - ar abiem rādījumiem).
3. rindkopa - TIKAI ja blokā „NĀKAMAIS SOLIS” ir ieraksts: viens teikums ar konkrēto darbību un kas to var izdarīt, un godīgi, ja citādi šie dati nav iegūstami.
4. rindkopa - bojājumi vienā svērtā teikumā.
5. rindkopa - TIKAI ja „VARIANTS: PRIVĀTS” un ir bloks „SVARĪGĀKAIS TEHNISKAIS RISKS”: 1-2 teikumi par šo risku šim auto (no risku sadaļas, ne izdomāts). „VARIANTS: B2B” - šīs rindkopas NAV.
Privātajam OBLIGĀTI arī brīdinājumi, ja tie ir datos: dīkstāves (abi datumi, iemeslu neminē), beigusies tehniskā apskate, būtisks cenas kritums, rūsas pazīmes - trūkstošos ieliek kods.
Variantu (B2B / privāts), secinājumu, tempus un nākamo soli nosaka kods - modelis tos neizlemj.`;

/** Nils 17.12: datu robu aizpilda ar loģisku aprēķinu (nobraukums + kopsavilkums). */
export const AI_GAP_FILL_REASONING_RULES = `ROBU AIZPILDĪŠANA (nobraukums, kopsavilkums): ilgu posmu bez rādījumiem NEKAD nenosauc tikai par „datu pārtraukumu” - raksti, cik nobraukts starp abiem zināmajiem rādījumiem un kāds ir vidējais temps („t. i. ap 3 000 km gadā”), un salīdzini ar citiem periodiem („intensitāte līdzīga / mainījusies”). Tempus ņem tikai no faktu lapas „NOBRAUKUMA TEMPI”, pats nepārrēķini. „Par N km vairāk” vienmēr kopā ar km gadā (citādi skaitlim nav mēroga). Ja tempi nav aprēķināti - robu nosauc ar abiem rādījumiem, bez sava aprēķina.`;

/** Nils 17.12: viens izpildāms solis ar adresātu, tikai no valstu tabulas. */
export const AI_ACTIONABLE_NEXT_STEP_RULES = `NĀKAMAIS SOLIS (kopsavilkums): tikai no bloka „NĀKAMAIS SOLIS” (valstu dokumentu tabula) - viens teikums: konkrētais dokuments vai darbība, kas to var izdarīt (piem. iepriekšējais īpašnieks, pārdevējs kopā ar pircēju CSDD), un godīgi „citos veidos šie dati nav iegūstami”, ja tā ir. Ja bloka nav - nākamo soli neizdomā un vispārīgus padomus neraksti.`;

/** Nils 17.12: bojājumi kopsavilkumā vienā svērtā teikumā. */
export const AI_DAMAGE_WEIGHED_SENTENCE_RULES = `BOJĀJUMI KOPSAVILKUMĀ: viens svērts teikums - gadi un raksturs (nelieli, lokāli, pēc rakstura kosmētiski / vidēja apjoma / skar nesošās daļas). Bez zonu un summu kataloga, bez avotu uzskaites. Ja bojājumu nav - īss teikums vai izlaid.`;

/** Nils 17.12: katrs skaitlis laukā vienreiz. */
export const AI_NUMBER_ONCE_RULES = `SKAITĻI VIENREIZ: katru skaitli (km, gadu, īpašnieku skaitu) laukā raksti vienu reizi un tikai tos, kas veido secinājumu - ne visu rādījumu katalogu.`;

/** Nils 17.12: sintēzes laukos bez avotu nosaukumiem. */
export const AI_NO_SOURCE_NAMES_IN_SYNTHESIS_RULES = `BEZ AVOTU NOSAUKUMIEM (kopsavilkums): neraksti AutoDNA, carVertical, CARFAX, dīleris / dīlera dati, izsoļu portālu nosaukumus, „neatkarīgi reģistri” - raksti faktu („2014. gadā fiksēts rādījums 7 000 km”). Car-Pass, NAP, CSDD drīkst tikai kā dokumenta vai iestādes nosaukumu nākamajā solī.`;

/**
 * Nils 31.12.2026 (Audi A3 8P, FlashMax pret nosūtīto) - ko Nils izņēma vai pārrakstīja. Katram laukam sava daļa,
 * lai kopīgais kanons neaug.
 */
export const AI_RISK_OWNER_EDITS_31_12_RULES = `RISKU RINDKOPAS BEIGAS (Nils 31.12): rindkopa beidzas ar faktu vai sekām, ko var just. NERAKSTI secinājumu no trūkstoša ieraksta („sūkņa maiņa nav apliecināta, tāpēc iespējama noplūde”) un nerindo riskus vārdos („tas ir galvenais risks”). Zobsiksnai pietiek ar maiņas datumu, km un cik kopš tā pagājis. Ja CSDD cieto daļiņu mērījums ir labs, daļiņu filtra rindkopa beidzas ar šo mērījumu.`;

export const AI_INSPECTION_OWNER_EDITS_31_12_RULES = `KLĀTIENES TEKSTS (Nils 31.12): bez sīkumiem, kas neko nemaina (pārnesumu skaits, sinhronizatori). Ja siksnas vai eļļas maiņa nav dokumentēta vai ir sena - raksti tieši „rēķinieties ar maiņu uzreiz pēc iegādes”. Sludinājuma foto redzamo raksti kā iespējamu („iespējami arī citi defekti, kas jāpārbauda klātienē”). Pareizs locījums: „dzinēju vēlams iedarbināt pilnībā aukstu”.`;

export const AI_FIRST_OWNER_DEALER_RULES = `PIRMAIS ĪPAŠNIEKS CITĀ VALSTĪ (Nils 31.12): ja avotā pirmajā reģistrācijas dienā ir „lietots komerciāli” vai dīleris, bet vēlāk auto ir citā valstī - tas var būt oficiālais dīleris, kas auto reģistrēja juridiski un īslaicīgi, un pirmais lietotājs to nopirka jaunu. Raksti kā iespēju, ne kā komerciālu ekspluatāciju; kad auto nonāca otrā valstī, ja avotos nav - „precīzi noteikt neizdevās, to var apliecināt pārdevējs ar dokumentiem”. Posmu bez rādījumiem sauc par ticamu tikai ar nosacījumu, ka dokumenti to apstiprina.`;

/** Vienreiz visos lauku promptos. Formāts (virsraksts + rindkopa) paliek lauka uzdevumā. */
export const AI_STYLE_CANON_SHARED = [
  AI_TONE_PRINCIPLE_RULES,
  AI_NO_PRAISE_RULES,
  AI_LENGTH_CEILING_RULES,
  AI_THIN_DATA_NO_PADDING_RULES,
  AI_FACTS_THREE_SOURCES_RULES,
  AI_DEALER_DATA_ABSENT_RULES,
  AI_DEALER_WORDING_RULES,
  AI_EUR_CANON_RULES,
  AI_OWNER_COUNT_RULES,
  AI_MILES_KM_RULES,
  AI_NO_CROSS_SECTION_REFS_RULES,
  AI_NO_UNSOURCED_FACTS_RULES,
  AI_ODOMETER_DROP_RULES,
  AI_INTERNAL_MARKERS_RULES,
  AI_NO_AUDIT_WORD_RULES,
  AI_HUMAN_DASH_RULES,
  AI_INTERMEDIARY_IMPORT_RULES,
  AI_SITUATION_AWARENESS_RULES,
  AI_NO_PURCHASE_VERDICT_RULES,
  AI_DEREGISTERED_NOT_EXPORT_RULES,
  AI_OIL_INTERVAL_DISCLAIMER_RULES,
  AI_NEW_CAR_WARRANTY_RULES,
].join("\n\n");
