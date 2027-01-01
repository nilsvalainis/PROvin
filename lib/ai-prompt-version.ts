/**
 * Bump when field-agent / expert / polish system prompts change in a way that
 * affects client-facing copy. Logged with every admin AI call.
 *
 * CHANGELOG:
 * - 2026-12-27.2 - faktu lapā 1. lapas kartītes servisa ierakstu skaits un īpašnieku skaits, ja tas atšķiras no lapas
 *   (lib/pre-pdf-section-check.ts brīdina par pretrunām starp kartītēm un tekstiem).
 * - 2026-12-27.1 - faktu kļūdas: aplīmējums tikai no avotu datiem / operatora piezīmēm (lib/vehicle-wrap-facts.ts), dīlera
 *   remonts tikai, ja darbs to nosauc, tempa teikums rāda lēcienu, gadskaitlis nav summa.
 * - 2026-12-25.4 - foto analīze ar īstām bildēm (izmēģinājums, tikai ar komandu «skati bildes»): lib/listing-photo-vision.ts.
 * - 2026-12-25.3 - foto analīzi AI neraksta (bildes neredz); faktu lapā foto teksts tikai cilvēka apstiprināts, citādi
 *   «bildes nav apskatītas»; apgalvojumi par bildēs redzamo citos laukos - brīdinājums (lib/listing-photo-review.ts).
 * - 2026-12-25.2 - odometra anomālijas teksts pēc Nila 25.12 versijas (manipulācija / korekcija pirmā, aprēķins, ievades
 *   kļūda tikai alternatīva); AI foto analīze 1-2 teikumi, ar roku rakstītu foto tekstu neīsina.
 * - 2026-12-25.1 - PROVIN VĀRDNĪCA un stils (Nils 25.12, BMW 530d): kaite, transmisijas tunelis u.c. vienā failā
 *   (lib/provin-client-wording.ts) - prompts, pēc-AI aizvietošana, brīdinājums pirms PDF; noslēguma pārbaude nemīkstina
 *   «odometra manipulācija».
 * - 2026-12-17.7 - Vivaro FlashMax: noslēguma pārbaude nemaina koda ieliktos teikumus (secinājums, nākamais solis,
 *   tempi, sadales piedziņa, odometra teksts) un redz valstu dokumentu tabulu; secinājums nav «pirkuma verdikts»;
 *   DE solis - HU protokoli (TÜV/GTÜ/DEKRA) un servisa grāmatiņa/rēķini; ODOMETRA ANOMĀLIJA pēc trajektorijas ar
 *   kanonisku tekstu, «manipulāciju pazīmju nav» aizliegts.
 * - 2026-12-17.6 - 2. reālā testa kārta: risku sadaļām pamatojums (spēcīga koda kaite / sadales tabula / dīlera
 *   ieraksts), citādi kods izmet; dīlera ieraksts tekstā kā datu atradums; sadales piedziņa tieši «<kods> dzinējam ir …»;
 *   «šajā nobraukuma posmā var parādīties». Kopsavilkums: secinājums ar konkrēto atradumu (bez «rūpīgi jāizvērtē»),
 *   tempi tikai no faktu lapas, «… nomaiņa ir ieteicama» nosacījuma formā.
 * - 2026-12-17.5 - Pēc reālā testa: risku sadaļā «Stiprās puses» neraksta (kods izmet); atsaukumi «nav atrasta» nav,
 *   ja kartē ir kampaņa; kopsavilkumā bez «pirms lēmuma par iegādi», B2B bez pirkuma ietvara, bez kategoriska
 *   «ir jānomaina»; B2B ≤ 900 zīmes ar tempiem. Pēcapstrāde: lib/tech-risk-text-postprocess.ts, lib/summary-postprocess.ts.
 * - 2026-12-17.4 - KOPSAVILKUMS PĒC GOLF ETALONA + RISKI PĒC DZINĒJA KODA (Nils 17.12): kopsavilkumā secinājuma teikums
 *   PIRMAIS, beigu «Kopsavilkums: …» vairs nav; nobraukuma tempi pa periodiem faktu lapā (robu aizpilda ar aprēķinu);
 *   NĀKAMAIS SOLIS no valstu dokumentu tabulas; B2B bez riska rindkopas, privātajam svarīgākais risks no risku sadaļas;
 *   veci kosmētiski bojājumi nav «jāpārbauda klātienē». Riski: sadales piedziņa tikai no tabulas pēc dzinēja koda
 *   (AI_TIMING_DRIVE_RULES riskos, apskatē, kopsavilkumā), koda kaites pirmās (AI_CODE_KNOWN_ISSUES_FIRST_RULES),
 *   Gemini 2.5 Pro karte un QA.
 * - 2026-12-17.3 - MANUĀLO LAUKU AIZSARDZĪBA + LOĢIKAS PĀRBAUDĪTĀJS (critic): ar roku labots lauks (teksts ≠ pēdējais
 *   AI nospiedums, lib/ai-field-origin.ts) FLASH MAX / ✨ tiek PAPILDINĀTS (manuālais teksts ir bāze promptā, drīkst labot
 *   valodu, noformēt «4 500 km», papildināt ar jauniem avotu faktiem); ja AI izmet manuālos faktus - lauks paliek.
 *   «Pārrakstīt pilnībā» tikai ar ķeksi FLASH MAX logā. Pēc FLASH MAX deterministiskie sargi (lib/ai-critic.ts: Stiprās
 *   puses risku sadaļā, KBA/NHTSA/Safety Gate/EUCARIS/Car-Pass bez datiem, «citos avotos nav iespējams», zādzība /
 *   norakstīšana bez pārbaudes, pārdevējam jautāt starpnieku ķēdē, izvests bez eksporta, avotu skaits, eļļa «nav
 *   veikta», skaitlis 3+ reizes, dublēti teikumi) + pēc izvēles AI critic (AI_CRITIC_ENABLED, Gemini Flash).
 * - 2026-12-17.2 - SITUĀCIJAS KARTE (lib/ai-situation-map.ts): deterministiska kopaina (valstu ķēde ar gadiem,
 *   LV statuss, pārdevēja tips un starpnieku ķēde, vecums + garantija, datu robi, B2B / privātpircējs) visu ✨ lauku
 *   kontekstā PIRMS kanoniskās faktu lapas (arī TR v2, Copilot, FLASH MAX noslēguma pārbaude). applyExpertFieldGuards
 *   starpnieku pazīmi ņem no kartes (kopsavilkums, apskate, bojājumu kopsavilkums).
 * - 2026-12-17.1 - Nila satura likumu bibliotēka lib/provin-style-canon.ts (viena vieta): SITUĀCIJAS APZIŅA
 *   (ieteikums izpildāms konkrētajā situācijā), LĒMUMU PIEŅEM KLIENTS (+ avotu skaits, noslēguma teikums nav verdikts),
 *   NOŅEMTS NO UZSKAITES nav IZVESTS, EĻĻAS INTERVĀLS (piebilde + OEM tikai, ja droši), JAUNS AUTO, korekcijas km
 *   tikai no faktiem; TIKAI RISKS viena konstante v1 + v2. Regresijas testi lib/ai-eval/law-regressions.test.ts.
 * - 2026-12-17.0 - STARPNIEKU ĶĒDE (Nils 17.12): ja auto ievests caur starpniekiem (vairākas valstis, LV neregistrēts,
 *   pārdevējs tirgotājs), nerakstīt „pajautājiet pārdevējam” par vēsturiskiem notikumiem; fiziska pārbaude + dokumenti.
 *   Pēcfiltrs lib/intermediary-import-guard.ts.
 * - 2026-10-06.3 - Eļļas PDF: zaļš/sarkans pret OEM bez oranža; sarkans
 *   nav apgalvojums, ka eļļa nav mainīta (apkope varēja būt ārpus dīlera).
 *   Mainīgs intervāls: „X līdz Y km”. Pilsētas 10 000 km paliek komentārs.
 * - 2026-10-06.2 - Eļļas lauks: pirmā rinda „Ražotāja intervāls: X km / Y mēn.”
 *   no motora koda/markas; PDF krāso zaļu/oranžu/sarkanu pret šo skaitli,
 *   pelēks paliek datu iztrūkumam. Pilsētas 10 000 km ir komentārs, ne OEM.
 * - 2026-10-06.1 - Dīlera komentārs un negadījumu kopsavilkums lasa viens otru:
 *   stikla / virsbūves remonts pie līdzīga datuma tiek sasaistīts ar negadījuma ierakstu.
 * - 2026-10-04.2 - Tehnisko risku izeja: noņem Gemini angļu iekšējo plānu
 *   (Internal Analysis / Web Search / I have analyzed), kas iekrita laukā.
 * - 2026-10-04.1 - FLASH MAX komentāra platums (Kompakts / Vidējs / Plašs).
 *   Kopsavilkuma trio pēc noklusējuma plašs, pārējie kompakti. Compact too_long
 *   Flash atkal saīsina; CITI AVOTI Copilot raksta izvēlētajā sadaļā.
 * - 2026-10-02.2 - Gemini 3 Flash vairs nesāk ar thinkingLevel „low” (apēda
 *   izeju, tukšs lauks). Tukša samaksāta atbilde pāriet uz 2.5 Flash;
 *   stripSourceFieldExpansions vairs neiztukšo jau uzrakstīto komentāru.
 * - 2026-10-02.1 - Avotu komentāri: Flash too_long vairs nesaīsina ✨ izeju
 *   (nogrieza rindkopas). Garums seko faktiem; tehniskais griests 4000.
 * - 2026-10-01.1 - Dīlera „Komentārs”: katrai lomai virsraksts savā rindā
 *   un tukša rinda pirms nākamās; pēc apmaksas saglabā <strong>+<br> HTML,
 *   nevis Gemini salīmēto vienu čupu.
 * - 2026-09-29.2 - Tehniskie riski: tikai aktuālie mezgli, bez nolieguma
 *   esejas; OM/M/N ģimenes mācību atslēgas; garāki tehnikas snippeti.
 * - 2026-09-29.1 - OM651 paka: ķēde aizmugurē, 100 kW ≠ 204 ZS, 722.6
 *   elektroplāksne ≠ 7G/DMF, EGR dzesētājs; aizliegta enciklopēdijas eseja.
 * - 2026-09-26.1 - Komentāru garums seko informācijai: maz datu = īss,
 *   daudz datu = garāks, vairākas rindkopas. Garš operatora ielīmējums
 *   (Papildu piezīmes AI) vai garš esošais lauka teksts atceļ rakstzīmju
 *   griestus un too_long Flash saīsinājumu - saturu nedrīkst apgraizīt.
 * - 2026-09-25.1 - OFICIĀLĀ DĪLERA DATI „Komentārs”: nav fiksētu rakstzīmju/
 *   rindkopu griestu (griesti citiem avotiem paliek); automātiskā API ielase
 *   ģenerē TIKAI šo lauku (nevis atsevišķu „Eļļas maiņas intervāli”) un iekļauj
 *   eļļas intervālu matemātiku kā papildu lomu tajā pašā komentārā; vienmēr
 *   Gemini Flash (nevis noklusējuma Claude), lai <strong> lomu struktūra
 *   (agregāti / servisa vēsture / nobraukuma saskaņa) tiktu ievērota.
 * - 2026-09-24.1 - 3. Kopsavilkums: fakti, tad ja vajag slēdziens ar
 *   servisa pārbaudi. Bez dual-history ievada, bez no-vienas-puses
 *   pretstatījuma, bez apgalvojumiem, kas datos nav pierādīti.
 * - 2026-09-23.7 - Testa brauciens: 7 pakāpju S-Tronic lēna uzsākšana
 *   pēc bremžu atlaišanas un strauja apstāšanās; divmasu spararata
 *   graboņa pie kreisā priekšējā riteņa aukstam un siltam; Audi V6
 *   TDI ~2012+ noplūdes gan pirms, gan pēc dinamiska slodzes brauciena.
 * - 2026-09-23.6 - Finnik TAXI: statuss „tikai juridiski”; vājām
 *   pazīmēm noslēgums „neizskatās pēc klasiska taksometra”.
 * - 2026-09-23.5 - Finnik TAXI: varbūtības forma; vājš nobraukums
 *   nav klasisks taksometrs, intensīvs km/APK var saskanēt ar pārvadājumiem.
 * - 2026-09-23.4 - Finnik TAXI: klientam „Nīderlandes oficiālie reģistri”;
 *   BPM atlaide līdz 2020. gadam benzīnam/dīzelim, elektroauto neatvieglo.
 * - 2026-09-23.3 - Finnik TAXI: virsraksts nav „taksometrs”; paskaidro,
 *   ka NL reģistra vārds ir plašāks par klasisku taksometru.
 * - 2026-09-23.2 - Finnik TAXI rindkopa īsāka: ielas taksometrs, platforma
 *   ar atļauju, pielāgots līgumpārvadājums, līzings šim darbam.
 * - 2026-09-23.1 - Finnik TAXI „Ja”: viena rindkopa tikai šajā avotā.
 *   Atzīme nav līzinga sinonīms; scenāriju šķiro pēc km/gadā un APK ritma.
 * - 2026-09-20.2 - Avotu komentārs: 1 rindkopa, ja pietiek; griesti 2-3
 *   (350-800 ir griesti, ne kvota). Ziemas sāls: bagāžnieka vāks / numura
 *   zīmes apgaismojums tikai ja vāks ir tērauds; plastmasa, stiklašķiedra,
 *   kompozīts, alumīnijs vai nezināms materiāls - šablonu neraksta.
 * - 2026-09-20.1 - Avotu komentāri = tikai fiksētais fakts. Teikuma paplašinājumi
 *   („Datu specifika”, „ierakstu trūkums neizslēdz…”, krāsas biezuma mērītājs)
 *   atļauti tikai kopsavilkuma sadaļās / 2. Ieteikumos. HYBRID vairs neprasa
 *   interpretēt pircējam; drošības tīkls stripSourceFieldExpansions +
 *   source_field_expansion self-correction.
 * - 2026-09-19.2 - Dīlera "Komentārs" (AI_DEALER_COMMENT_CONSTRUCTION_RULES),
 *   balstīts uz 96 reālu komentāru analīzi: aizliegts sākt ar "Oficiālā dīlera
 *   dati sniedz/apstiprina..." (bija ~40% gadījumu); kanoniska 3-lomu struktūra
 *   (agregātu identifikācija / servisa vēsture / nobraukuma saskaņa), katra
 *   loma tikai ja datos ir pamats; garuma disciplīna ~600-1000 rakstzīmes
 *   (bija izkliede 73-3654); viens <br> stils visam laukam.
 * - 2026-09-19.1 - Avotu lauki = fakti tikai (AI_SOURCE_FIELDS_FACTS_ONLY_RULES):
 *   vispārīgs "obligāti pilna diagnostika" ieteikums tikai Kopsavilkumā +
 *   nobraukuma/negadījumu kopsavilkumos; "galvenais pirkuma risks" aizliegts;
 *   "bufer(is/a/i)" → "bamperis/bampera/bamperi" (banned vocab + few-shot fix);
 *   zaudējumu summas interpretācija (AI_DAMAGE_CLAIM_CONTEXT_RULES) tikai
 *   negadījumu kopsavilkumā/Kopsavilkumā, avotu laukos tikai fakts; cieto
 *   daļiņu skaitlisks references (100k/1M) pret izdomātu "palielināts" pie
 *   triviāliem skaitļiem; "mūža eļļa ... nenodrošina" šablona teikums aizliegts;
 *   nobraukuma komentārs: straujš (>50%) pēdējo 2 gadu tempa kritums pirms
 *   importa - konteksta piezīme, ne apgalvojums; dīlera "Komentārs" vairs
 *   nedublē Eļļas maiņas intervālu matemātiku, aizliegts meta-komentārs par
 *   formatēšanu; Kopsavilkums (3.) pārstrukturēts uz divām daļām - "Kopējā
 *   aina" (viena plūstoša rindkopa) + "Rekomendācija" (īsa).
 * - 2026-09-15.1 - ASV avota komentārs: NMVTIS/salvage/foto, bez VIN Audit/Carfax
 *   zīmola klienta tekstā; Lite vs Full seguma godīgums.
 * - 2026-09-14.1 - Nobraukuma forenzikas brīfi (temps, avotu neatkarība,
 *   odometra robežas) kodā; FLASH MAX vispirms raksta avotu salīdzinājumu
 *   kā lietas kopskatu (Sonnet); too_long labo ar Gemini Flash.
 * - 2026-09-12.1 - Ātrie vērtējumi: jaunas sagataves, multi-select sadaļās,
 *   oficiālā dīlera sadaļa; closer bez em dash.
 * - 2026-09-11.4 - CRITICAL: D5244T11 = ~158 kW two-stage biturbo (ne viens
 *   turbo); pakas ir prior, kas JĀPĀRBAUDA pret šī auto kW/kodu pirms rakstīšanas.
 * - 2026-09-11.3 - Agregātu pakas: OM642/OM651, N47/N57, EA888 gen1/2 vs gen3,
 *   EA189/EA288, PureTech/wet belt, Volvo Drive-E D4; kW+cm³+gads visiem.
 * - 2026-09-11.2 - Volvo D5: sadalīta viens-turbo vs biturbo; kW+cm³+gads
 *   aizstājējs; tehnisko risku aizliegums sākt ar „aprīkota ar…”.
 * - 2026-09-11.1 - Klienta valoda: bez AI-šablona („tuvākā laika ieguldījums”,
 *   „Kas NAV dārgs”, „divējādu ainu”, „dokumentāri pierādījumi”); kopsavilkums
 *   1–2 rindkopas ar skaidru rekomendāciju; portfeļa lasīšana pirms interpretācijas;
 *   krāsas biezums ne avotu komentāros; apkopes robs >30k km/24 mēn. = ārpus dīlera
 *   iespēja; OM654 paka + ENGINE|kods mācījumi ar lielāku budžetu.
 * - 2026-09-07.3 - Agregāti VISIEM ražotājiem: vispirms dzinēja kods, tad
 *   meklēšana šim kodam, tad komentārs. Pakas un ķēde/zobsiksna nav Audi-only.
 * - 2026-09-07.2 - Klienta valoda: bez „labvēlīgs signāls”; pārdevēja portrets
 *   = fakti no sudzibas.lv/Google, paaugstināts risks tikai pie sistemātiskām
 *   sūdzībām; eļļas robs ≠ risks; zobsiksna/ķēde tikai pēc šī motora; dīlera
 *   Veiktie darbi uzvar „jāmaina”; pakas tikai sakrītošam kodam; ziemas sāls
 *   tikai pēc reālas LV/LT/EE; krāsa 100-150 / 50-150 µm; FLASH MAX piezīme
 *   paliek tajā avotā, uz kuru attiecas.
 * - 2026-09-07.1 - „kontūrā” aizliegts klienta tekstā: virsbūvē (krāsa) vai
 *   sistēmā (elektronika / programmatūra).
 * - 2026-09-04.1 - Gara domuzīme "—" un en dash "–" aizliegtas visā klienta
 *   tekstā (mājas lapa, B2B, e-pasti, atskaites). Vietā: komats, kols, jauns
 *   teikums vai īsā ASCII "-" (24-72h, 2007-2015).
 * - 2026-08-29.1 — Ātrie vērtējumi: sagataves turpina to pašu rindkopu
 *   (punkts + viena atstarpe), bez 1. 2. 3. saraksta.
 * - 2026-08-26.1 — Ieteikumi: katram auto viena virsbūves/krāsas-biezuma
 *   sadaļa (mērītājs, 100-150 µm / nobīde 50-150, iekšējās ailes).
 *   Tipiskais garums 6-12, lai šī sadaļa neizstumtu citus soļus.
 * - 2026-08-25.4 — Dānija: līzings + privāta reģistrācija = 2 īpašnieki
 *   (līgumu ķēde nav jauni īpašnieki; ārvalstu pirmā reģistrācija nav DK).
 * - 2026-08-25.3 — DĀNIJAS REĢISTRI: īpašnieku skaits tikai Dānijā
 *   (ārvalstu pirmā reģistrācija nav Dānijas īpašnieks).
 * - 2026-08-25.2 — Dānijas īpašnieku skaits tikai no reģistrācijas darbībām
 *   (ne OCTA polišu maiņām).
 * - 2026-08-25.1 — Dānijas īpašnieku skaits: OCTA kompāniju maiņu aplēse
 *   (nav oficiāls DMR saraksts); PDF avota virsraksts DĀNIJAS REĢISTRI.
 * - 2026-08-24.3 — Citu auditu atmiņa: tikai stils/vārdi/pieredze; sveša auto
 *   fakti (plēve u.c.) tiek izņemti no injekcijas un izejā noķerti.
 * - 2026-08-24.2 — Plēve tikai ja ŠĪ auto datos ir aplīmēšana; uzdevuma
 *   rindas un citu auditu fragmenti vairs neuzspiež plēvi katram auto.
 * - 2026-08-24.1 — Ziemas sāls / rūsa: ja auto gadiem Latvijā / Lietuvā /
 *   Igaunijā (īpaši SUV), riskos un ieteikumos obligāti tipiskās vietas
 *   (arkas, sliekšņi, bagāžnieka vāks). Cinkojums un svaiga TA neatceļ.
 * - 2026-08-23.6 — Sarunvaloda: „uzturēšanas punkts” → „tuvākā laika
 *   ieguldījums”; „integritāte” → „stāvoklis”.
 * - 2026-08-23.5 — Fotogrāfiju analīze: ģenerē arī bez pievienotām bildēm
 *   (no sludinājuma teksta / pasūtījuma datiem; neizdomā vizuālas detales).
 * - 2026-08-23.4 — Oficiālā dīlera lauks „Eļļas maiņas intervāli”: īsa
 *   intervālu matemātika no visiem avotiem; pārējie aģenti neraksta šo eseju.
 * - 2026-08-23.3 — Plēves atjaunošanas formulējums: divi teikumi (ražotājs
 *   nezināms → sarežģīta detaļu atjaunošana; tona maiņa → atjaunotā detaļa
 *   var būtiski atšķirties), ne viens semikola teikums.
 * - 2026-08-23.2 — Aplīmēšana ar plēvi: ja minēta jebkurā laukā, jāpiemin
 *   riskos un kopsavilkumā kā neredzamā krāsojuma risks (ne kā pierādīts defekts).
 * - 2026-08-23.1 — Visiem aģentiem: CSDD TA nosegums (svaiga ≤3 mēn. / spēkā /
 *   beigusies), nezināmais nav risks, nosacīta risku kvota, riski ≠ apskate,
 *   sarunvalodas termini ar self-correction, stila korpuss (adaptē, nekopē).
 * - 2026-08-22.1 — Ātrie vērtējumi: jaunās operatora sagataves, closer
 *   pēc noklusējuma, sagatavju frāzes drīkst ņemt vārds vārdā.
 * - 2026-08-19.2 — Klienta komentāros nav * / **. Virsraksts savā rindā,
 *   tad rindkopa. Nenoslēgtus Gemini „** ” prefiksus noņem pēcapstrāde.
 * - 2026-08-19.1 — Tehnisko risku analīze: pirmā rindkopa ir riska fakts,
 *   ne auto/agregāta prezentācija. Identifikācija paliek iekšēja.
 * - 2026-08-18.6 — Vienotais avots (lib/provin-banned-vocabulary.ts) aizliegtajam
 *   vārdu krājumam: prompts (PROVIN_REPORT_COPY_VOCABULARY) un eval
 *   (comment-quality.ts) tagad lasa TO PAŠU sarakstu. Self-correction retry:
 *   admin-ai-dispatch.ts pēc ģenerēšanas palaiž evaluateExpertCommentQuality()
 *   un pie kritiska pārkāpuma (aizliegts vārds, izdomāta EUR summa) automātiski
 *   pieprasa VIENU korekcijas mēģinājumu tam pašam modelim. Pievienots
 *   `npm run eval:prod-sample` — CLI izlases pārbaude reāliem melnrakstiem.
 * - 2026-08-18.5 — izņemts vārds "saime" (agregāts/konstrukcija/paaudze), "Baltija"
 *   sadalīts pa valstīm (Latvija/Lietuva/Igaunija), "injektori" → "iesmidzinātāji
 *   (sprauslas)", "vidējs uzturēšanas risks" → "ierasta uzturēšanas izmaksa",
 *   "kontrolpunkts klātienē" → "jāpārbauda klātienē". EUR drošības tīkls
 *   (stripUnauthorizedEuroAmounts) pievienots tehnisko risku, apskates un
 *   kopsavilkuma laukiem. VW 3.0 V6 TDI protokols papildināts (kW varianti,
 *   pārnesumkārbas, Quattro piedziņas komponentes).
 * - 2026-10-08.1 - Klātienes ieteikumi: ja datos ir jumta lūka / panorāmas
 *   lūka, obligāta pārbaude par drenāžu, mitrumu un slapjiem paklājiem.
 *   VW grupā, īpaši Volkswagen, tas ir tipiski. Bez lūkas datos tēmu
 *   neizdomā.
 * - 2026-10-08.2 - BMW E60/E61 dārgo slazdu saraksts (Active Steering u.c.)
 *   vairs netiek likts uz 3. sēriju (E90/F30 u.c.). E60 paka tikai E60/E61.
 * - 2026-10-16.2 - Tehnisko risku ievads: aizliegts tikai slavinošs sākums
 *   (veiksmīgākais / uzticamākais / Agregātu identifikācija); aprīkojums +
 *   šī mezgla risks atļauts. Klienta tekstā vietā „obligāti / kritiski /
 *   netiek rekomendēts” lieto konsultatīvu formu. N57 klaņu šāles: apstiprināta
 *   tipiska kaite (avots: īpašnieks), KB verified, neflagot restatement.
 * - 2026-10-16.1 - LENGTH_RULES_V2: TR 1200-2500 / 4-7 sadaļas un
 *   „Nākamajos 100 000 km” (ICE); kopsavilkums 500-900 ar Fakti + Mūsu ieteikums;
 *   konsultatīvi formulējumi; G1-G4 ar vienu pārģenerēšanu. Aiz karoga.
 * - 2026-10-14.1 - Laikposma sludinājumi (Pārdošanai piedāvātas u.c.) nav
 *   fiziska valstu maiņa; AI un PDF to neinterpretē kā imports DE/NL/PL.
 * - 2026-10-13.1 - Aizliegts personas lietvārds klienta tekstā (LV e-vārds
 *   un infleksijas, ekspertīze, EN expert, RU эксперт, DE Experte); prompts
 *   bez personas lietvārda; deterministisks izejas filtrs pirms saglabāšanas.
 * - 2026-10-08.3 - Rūsas josla plašāka par LV/LT/EE, ja datos ir ilga
 *   ekspluatācija (Zviedrija, Somija, Norvēģija, Dānija, Austrija, Polija,
 *   Vācijas lejasdaļa, Austrumvācija). Itālija/Francija: vizuāla piesardzība.
 *   Valsti neizdomā. Aizliegts datu „vakuums”; kloķvārpstas skriemelis (demferis).
 * - 2026-10-16.1 - Servisa ierakstus lasa burtiski: eļļas OEM pēc koda/modeļa/gada
 *   (neizdomāt 24 mēn., ja plāns ir 1 gads); dīlera kategorija nav kārbas eļļa;
 *   standarta apkopes rinda nav defekts; bez avotu URL un „eksperts”; PDF
 *   nerāda tukšus „km nav” / „Nav ierakstu”. Riskos 150-200 tūkst. km sadaļa
 *   šī auto mezgliem. H5H/TCe paka: GPF, RN17, ieplūdes kvēpi, sadales vāks.
 * - 2026-10-17.0 - Draft KB data/kb/*.yaml; EUR lint lasa failus (tikai
 *   status verified). N57 šāles kā tipiska kaite. Gemini TR few-shot no 04.
 * - 2026-10-17.1 - KB EUR joslas izslēgtas (Nils 17.10). B1-B8 pretrunas
 *   nav KB/promptos, gaida Nila lēmumu.
 * - 2026-10-17.2 - Dīlera-only produkts: komentāri tikai no dīlera datiem;
 *   Key Read un tukšie km paliek PDF. Pēc jauninājuma uz auditu / MINI
 *   izolācija krīt. OEM-garāks eļļas solis PDF neitrāls, ne sarkans.
 * - 2026-10-17.3 - KANONISKIE FAKTI visos ✨ promptos; kompakts konteksts
 *   (avoti: lapa + verdikti; kopsavilkums: lapa + komentāri vienu reizi).
 *   Pretrunu pārbaude pret lapu (odometra kritums, īpašnieki/maiņas, DE/LV).
 *   Iekšējo noplūžu filtrs. Prepare Draft: nobraukums/negadījumi pirms avotiem;
 *   avotu salīdzinājums tikai ar PROVIN_AUTO_SOURCES_COMPARISON=1.
 * - 2026-10-17.4 - Stila kanons vienā vietā (A1-A12 bez A3, M1-M14, P1-P13).
 *   Smart = gemini-3.8-flash noklusējums; PRO = claude-opus-5-5 tikai pēc pogas.
 * - 2026-10-17.5 - DASHES kanons: ģenerētajā tekstā tikai ASCII "-";
 *   applyProvinHumanDashes pirms saglabāšanas un PDF renderī.
 * - 2026-10-17.6 - Krāsas biezums: viens statisks bloks (100 līdz 150 / 50 līdz 150 µm)
 *   renderēšanas laikā; AI lekciju neģenerē.
 * - 2026-10-19.0 - B2B dīlera automātika: VIN Decoder + OE vēsture; Gemini
 *   komentārs PRO klienta valodā vai RAW oriģinālvalodā; zīmols PROVIN.
 * - 2026-10-19.1 - Tikai km: avota jūdzes pārrēķina (1 mi = 1.609344 km)
 *   un klienta tekstā jūdzes / mi / mph neraksta.
 * - 2026-10-21.0 - OE VIN Lookup ir degvielas/dzinēja avots; komentārs
 *   nedrīkst runāt pretī ielādētajiem laukiem.
 * - 2026-11-03.0 - Automātisks Claude Sonnet pēdējais pārskats pēc ✨ / PRO /
 *   Copilot prozas: gramatika, stils un vājš tehniskais formulējums, bez
 *   jauniem auto faktiem. JSON shēmas izvilkumi paliek neskarti. Haiku
 *   dispatch ceļā slīpē tikai vienu reizi.
 * - 2026-11-03.1 - Automātiskais pēdējais pārskats ir Claude Opus
 *   (`claude-opus-5-5`). Manuālā ✨ gramatika paliek Sonnet.
 * - 2026-11-21.1 - Pirmā reģistrācija: viena (agrākā jebkurā valstī), valsts no
 *   tās pašas loģikas kā „Vēstures kopsavilkums”; nacionālās reģistrācijas
 *   („Somijā”, „Latvijā”) faktu lapā atsevišķi; nekad „pasaulē”.
 * - 2026-11-22.0 - Dīlera dati: „Eļļas maiņas intervāli” tikai secinājumi (tabulas soļus
 *   nepārraksta, bez lielajiem mezgliem); „Komentāri” bez identifikācijas, vizīšu saraksta
 *   un eļļas tēmas - tikai remonti, kampaņas, km nekonsekvence, ko pārbaudīt. Opus pārbaudē
 *   „atkartojums” starp laukiem.
 * - 2026-11-23.0 - Faktu lapā „CSDD reģistra signāli” no e.csdd teksta: liegumi (ja sadaļas nav -
 *   „nav pārbaudīts” un aizliegums rakstīt „liegumu nav”), CSNg, noņemts no uzskaites / atļauja
 *   beigusies, OCTA nav vai īstermiņa, nodoklis nav samaksāts, tirdzniecības reģistrs, pilnvara,
 *   atkārtoti TA defekti un apskašu ar vērtējumu 2/3 skaits. Dīlera datu komentāros nav.
 * - 2026-11-24.0 - Faktu lapā „Īpašnieku periodi” (PDF bloks «Īpašnieki un nobraukums»): katra perioda
 *   ilgums un km, odometra samazinājums periodā, periodi bez nosakāma km, īsi turēšanas periodi (< 1 g.),
 *   ārvalstu km zināms tikai līdz gadam X. Blokā tos neraksta - CSDD komentārā pieminēt faktiski
 *   (dīlera / Business variantā bez ieteikumiem).
 * - 2026-11-25.0 - Jauns avots CARFAX (carfax.eu PDF): avota komentāra fokuss (ātrā pārbaude, bojājumu
 *   zonas / smagums, drošības spilveni, salvage; remonta aplēse nav izmaksa; dīleris nav īpašnieks),
 *   Copilot avotu sarakstā `carfax`.
 * - 2026-11-26.0 - Eļļas intervāli: «intervāls / intervāli starp eļļas maiņām», nekad «solis / soļi»
 *   (prompti un faktu lapa); piebildi par neatkarīgu servisu un ierakstiem bez darbu apraksta pievieno kods.
 * - 2026-12-01.0 - Ziemas sāls: valstis tikai no brīfa rindas «Ekspluatācija fiksēta:» (bez piemēru saraksta
 *   «Zviedrija, Somija…»); noliegumi («Latvijā nav reģistrēts») nav pierādījums. Neliels kritums starp dažādu
 *   valstu reģistriem - «iespējama odometra korekcija vai datu neatbilstība; jāpārbauda». FLASH MAX noslēguma
 *   pārbaude redz visus avotus un neievieš jaunus faktus.
 * - 2026-12-02.0 - «Negadījumu vēsture» -> «Bojājumu vēsture» (ieraksts var būt arī tāme / aprēķins, ne avārija;
 *   «negadījums» tikai, ja avots tā fiksē). «3. Kopsavilkums» noslēguma teikums: 5 scenāriji pēc faktu lapas
 *   (lib/report-closing-sentence.ts), tikai konstatētais, bez verdikta; teikumu pievieno kods.
 * - 2026-12-04.0 - Viena eļļas faktu lapa (lib/engine-oil-prompt-list.ts `buildEngineOilFactsLines`) autoram,
 *   kanoniskajai faktu lapai un faktu pārbaudei: maiņas («pēc ražotāja apkopes programmas» = eļļas maiņa),
 *   intervāli km/mēn., ražotāja intervāls ar avotu, pārsniegumi. Eļļas lauka autors vairs neredz savu veco
 *   tekstu. Faktu pārbaude: teikums par vienu ierakstu nav visu maiņu noliegums; no faktiem aprēķināti
 *   skaitļi (starpības, intervāli) ir pamatoti.
 * - 2026-12-18.0 - Nobraukuma tempa anomālijas (BMW 530d): kods aprēķina periodus ar neparasti mazu / lielu tempu
 *   (lib/mileage-rate-anomalies.ts), situācijas karte un faktu lapa tos rāda kā «OBLIGĀTI pieminēt» (kanonā nav -
 *   prompta griesti); nekad «mierīgs / normāls lietošanas posms». Kanonisko teikumu ieliek kods, faktu pārbaude pirms PDF brīdina.
 * - 2026-12-22.0 - Tirgus skaitļi kodā (lib/market-facts.ts): dienas pārdošanā, cenas izmaiņa un novirze no mediānas
 *   nāk kā «TIRGUS APRĒĶINS (kods)»; AI raksta tikai komentāru.
 * - 2026-12-23.0 - BMW 530d / 540i / Golf kļūdas kodā: ievades kļūda starp viena avota rādījumiem, faktiskais nobraukums
 *   kopsavilkumā, izplūdes mērījumi pa apskatēm, sludinājuma sākuma km, daļiņu filtrs riskos, remonta aplēse nav atlīdzība.
 *   Nobraukuma kritums līdz 1 000 km («SĪKS KRITUMS») - neitrāls teikums, nekad korekcija.
 * - 2026-12-23.1 - Pārdevēja portrets: atsauksmes, vērtējumi, sūdzības un to neesamība tikai no dotajiem datiem;
 *   nepamatotu teikumu izņem kods (lib/seller-review-claims-guard.ts).
 * - 2026-12-27.3 - Ar roku aizpildīts lauks vienmēr tiek pārskatīts: bez avotu datiem vai bildēm - noslīpēts
 *   (lib/manual-field-polish.ts), pazudušie operatora fakti ielikti atpakaļ, nevis lauks izlaists.
 * - 2026-12-27.4 - Kopsavilkums (Multivan): kods neatstāj pārgrieztus teikumus; beigušos apskati, cenas kritumu no 10 %
 *   un rūsas pazīmes fotogrāfijās ieliek kods (lib/summary-alerts.ts); rindkopas saistītas ar pārejām.
 * - 2026-12-29.1 - Riski «pārāk maigi» (Nils 29.12): pamatojuma sargs patur sadaļas ar KB / kontrolsaraksta / datu /
 *   identificēta agregāta pamatu, izmet tikai pretrunīgo un dublikātus ar iemeslu karogos (lib/tech-risk-grounding.ts);
 *   KB meklēšana kods -> ģimene -> tilpums/jauda, citādi IDENTIFIKĀCIJAS LAPA (lib/powertrain-knowledge-lookup.ts);
 *   atsaukumi tikai ar attiecināmību šim auto; bez «150-200 outlook», «max 1-2», «sadaļu izlaiž»; valodas etalons
 *   (varbūtība, «ātrumkārba», skaitlis tikai no KB / datiem).
 * - 2026-12-31.0 - Audi A3 (FlashMax pret nosūtīto): risku rindkopu beigas, klātienes sīkumi, pirmais īpašnieks-dīleris citā
 *   valstī kā iespēja, bojājumi «nav» divās rindkopās, portrets tikai fakti; tirdzniecības reģistra auto - bez atļaujas
 *   termiņa un OCTA kopsavilkumā; locījumi «dzinēju iedarbināt aukstu» un labs DPF mērījums - kodā.
 * - 2027-01-01.0 - Ražotāja eļļas intervāls TIKAI no pierādīta avota par šo auto (admins, ražotāja plāns šim VIN, rūpnīcas
 *   kods). Citādi to nepiemin vispār un nevērtē - tikai fakti un grafiks. Markas / dzinēja noklusējumi un AI meklēšana
 *   izņemta; AI un vecos tekstus attīra kods (lib/oil-unproven-oem.ts).
 * - 2027-01-01.1 - Ražotāja atsaukumi IZŅEMTI visur (karte, riski, kopsavilkums, klātiene, avotu komentāri, faktu lapa);
 *   paliek tikai dīlera kampaņas dīlera datos. AI tekstu attīra kods (lib/recall-text-law.ts); klātienes teikuma par
 *   pārbaudi pie dīlera vairs nav.
 */
export const PROVIN_AI_PROMPT_VERSION = "2027-01-01.1";
