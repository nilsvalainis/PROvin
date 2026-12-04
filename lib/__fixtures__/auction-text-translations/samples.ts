/**
 * Izsoļu aprakstu tulkošanas paraugi (02.12, Nils): vācu / holandiešu / franču pārdevēju teksti AUTO1, Openlane,
 * BCA, Autobid stilā ar GAIDĀMO tulkojumu - dabiska auto tehniķa latviešu valoda, ne burtisks tulkojums.
 * Nils tos pārbaudīs ar atsevišķu pārbaudītāju; testos tie ir AI atbildes mock un kvalitātes atskaites punkts.
 * 02.12 (neatkarīga pārbaude): 8 paraugi laboti (termini, «ar ... km nobraukumu»), pievienoti 5 sarežģīti (p1-p5) ar slazdiem -
 * atrunas, saīsinājumi, tehniskā apskate, krusa; `mustNotContain` - tipiskās kļūdas, kurām tulkojumā NAV jābūt.
 * Nav personas datu, nav VIN.
 */
export type AuctionTextTranslationSample = {
  id: string;
  /** Avota valoda. */
  from: "de" | "nl" | "fr";
  /** Portāla stils (tikai atsaucei). */
  style: string;
  source: string;
  expectedLv: string;
  /** Termini, kam OBLIGĀTI jābūt tulkojumā (testu pārbaude). */
  mustContain: string[];
  /** Tipiskās kļūdas (burtiskums, izdomājums, pazaudēta atruna) - tulkojumā nedrīkst būt. */
  mustNotContain?: string[];
};

export const AUCTION_TEXT_TRANSLATION_SAMPLES: readonly AuctionTextTranslationSample[] = [
  {
    id: "de-kurven",
    from: "de",
    style: "AUTO1",
    source: "Wenn man um Kurven fährt, hört man ein Klackern von vorne links. Motorkontrollleuchte leuchtet. Fahrzeug wurde nicht Probe gefahren.",
    expectedLv: "Braucot pagriezienos, priekšā kreisajā pusē dzirdama klakšķēšana. Deg dzinēja kontrollampiņa. Testa brauciens nav veikts.",
    mustContain: ["pagriezienos", "priekšā kreisajā pusē", "klakšķēšana", "dzinēja kontrollampiņa", "Testa brauciens"],
    mustNotContain: ["līkumiem", "cilvēks"],
  },
  {
    id: "de-getriebe",
    from: "de",
    style: "AUTO1",
    source: "Getriebe schaltet verzögert vom 2. in den 3. Gang, Kupplung rutscht beim Anfahren. Serviceheft vorhanden, letzter Service bei 142.300 km.",
    expectedLv:
      "Ātrumkārba no 2. uz 3. pārnesumu pārslēdzas ar aizkavēšanos; uzsākot kustību, sajūgs slīd. Servisa grāmatiņa ir, pēdējā apkope veikta ar 142 300 km nobraukumu.",
    mustContain: ["Ātrumkārba", "pārnesumu", "sajūgs slīd", "Servisa grāmatiņa", "142 300 km"],
    mustNotContain: ["pie 142", "142.300"],
  },
  {
    id: "de-steinschlag",
    from: "de",
    style: "Autobid",
    source: "Steinschlag in der Windschutzscheibe im Sichtfeld des Fahrers, Stoßstange hinten mehrfach lackiert, Kratzer an der Beifahrertür.",
    expectedLv:
      "Vējstiklā vadītāja redzes laukā akmens izsitums, aizmugurējais buferis vairākkārt krāsots, priekšējā pasažiera durvis saskrāpētas.",
    mustContain: ["Vējstiklā", "akmens izsitums", "aizmugurējais buferis", "krāsots", "priekšējā pasažiera durvis", "saskrāpētas"],
    mustNotContain: ["šķemba", "lakots"],
  },
  {
    id: "de-unfall",
    from: "de",
    style: "Autobid",
    source: "Unfallschaden vorne rechts instandgesetzt, Spaltmaße ungleichmäßig. Reifen hinten unter 3 mm.",
    expectedLv:
      "Avārijas bojājums priekšā labajā pusē ir salabots, spraugas starp virsbūves detaļām nevienmērīgas. Aizmugurējo riepu protektora dziļums mazāks par 3 mm.",
    mustContain: ["priekšā labajā pusē", "salabots", "spraugas", "protektora dziļums", "3 mm"],
  },
  {
    id: "nl-tikken",
    from: "nl",
    style: "Openlane NL",
    source: "Motor maakt tikkend geluid bij koude start, olielekkage bij de carterpan. Airco blaast niet koud.",
    expectedLv:
      "Aukstam dzinējam pēc iedarbināšanas dzirdama tikšķēšana; eļļas noplūde pie eļļas vāceles. Kondicionieris nepūš aukstu gaisu.",
    mustContain: ["Aukstam dzinējam", "tikšķēšana", "eļļas noplūde", "eļļas vāceles", "Kondicionieris"],
    mustNotContain: ["klaudzoņa", "klabēšana"],
  },
  {
    id: "nl-krassen",
    from: "nl",
    style: "BCA NL",
    source: "Diverse krassen en deuken rondom, voorbumper gescheurd, linker koplamp beschadigd. Reservesleutel ontbreekt.",
    expectedLv:
      "Visapkārt vairāki skrāpējumi un iespiedumi, priekšējais buferis ieplīsis, kreisais priekšējais lukturis bojāts. Rezerves atslēgas nav.",
    mustContain: ["skrāpējumi", "iespiedumi", "priekšējais buferis", "ieplīsis", "kreisais priekšējais lukturis", "Rezerves atslēgas nav"],
    mustNotContain: ["saplēsts"],
  },
  {
    id: "fr-roulement",
    from: "fr",
    style: "Openlane FR",
    source: "Voyant moteur allumé, bruit de roulement à l'arrière gauche. Embrayage en fin de vie. Véhicule vendu en l'état, sans garantie.",
    expectedLv:
      "Deg dzinēja kontrollampiņa, aizmugurē kreisajā pusē dzirdams riteņa gultņa troksnis. Sajūgs gandrīz nodilis. Automašīna tiek pārdota esošajā stāvoklī, bez garantijas.",
    mustContain: ["dzinēja kontrollampiņa", "riteņa gultņa troksnis", "Sajūgs", "esošajā stāvoklī", "bez garantijas"],
    mustNotContain: ["tādu, kāds", "dzīves beigās"],
  },
  {
    id: "fr-rayures",
    from: "fr",
    style: "BCA FR",
    source:
      "Rayures sur le pare-chocs avant et l'aile avant droite, jante avant gauche frottée. Carnet d'entretien présent, distribution remplacée à 120 000 km.",
    expectedLv:
      "Skrāpējumi uz priekšējā bufera un labā priekšējā spārna, priekšējais kreisais disks nobrāzts. Servisa grāmatiņa ir, gāzu sadales mehānisma piedziņa nomainīta ar 120 000 km nobraukumu.",
    mustContain: ["priekšējā bufera", "labā priekšējā spārna", "disks nobrāzts", "Servisa grāmatiņa", "gāzu sadales", "120 000 km"],
    mustNotContain: ["zobsiksna", "pie 120"],
  },
  // --- Sarežģītie (neatkarīgā pārbaudītāja paraugi): atrunas, saīsinājumi, apskates, pieņēmumi. ---
  {
    id: "p1-de-unfallfrei",
    from: "de",
    style: "AUTO1",
    source:
      "Unfallfrei lt. Vorbesitzer, jedoch Nachlackierung an Tür hi. li. und Seitenwand messbar (bis 380 µm). Vorschäden nicht bekannt. HU/AU neu, 2 Schlüssel, scheckheftgepflegt bis 98.450 km.",
    expectedLv:
      "Pēc iepriekšējā īpašnieka teiktā, automašīna nav cietusi avārijās, tomēr mērījumi uzrāda atkārtotu krāsojumu kreisajās aizmugurējās durvīs un sānu panelī (līdz 380 µm). Par iepriekšējiem bojājumiem ziņu nav. Tehniskā apskate un izmešu pārbaude (HU/AU) tikko veikta, 2 atslēgas, apkopes ar ierakstiem servisa grāmatiņā veiktas līdz 98 450 km.",
    mustContain: ["iepriekšējā īpašnieka teiktā", "nav cietusi avārijās", "kreisajās aizmugurējās durvīs", "380 µm", "ziņu nav", "Tehniskā apskate", "2 atslēgas", "98 450 km"],
    mustNotContain: ["hi. li.", "Vorbesitzer", "bojājumu nav", "lakojum"],
  },
  {
    id: "p2-de-maengel",
    from: "de",
    style: "Autobid",
    source:
      "Mängel: ZMS rasselt im Leerlauf, Ölwanne ölfeucht, Bremsscheiben VA eingelaufen, Querlenkerbuchse vo. re. ausgeschlagen. DPF-Warnung im Display. Fzg. fahrbereit, Überführung auf eigener Achse nicht empfohlen.",
    expectedLv:
      "Trūkumi: divmasu spararats tukšgaitā grab, eļļas vācele nosvīdusi ar eļļu, priekšējās ass bremžu diski izdiluši, priekšējās labās šķērssviras bukse izdauzīta. Displejā kvēpu filtra (DPF) brīdinājums. Automašīna ir braucamā stāvoklī, taču pārdzīt to pašgaitā nav ieteicams.",
    mustContain: ["Trūkumi", "divmasu spararats", "eļļas vācele", "nosvīdusi", "priekšējās ass bremžu diski", "šķērssviras bukse", "kvēpu filtra", "braucamā stāvoklī", "nav ieteicams"],
    mustNotContain: ["noplūde", "epieciešama", "ZMS", "Fzg"],
  },
  {
    id: "p3-nl-apk",
    from: "nl",
    style: "Openlane NL",
    source:
      "APK tot 14-03-2027. NAP: logisch. Schade aan onderzijde: bodembeschermplaat gescheurd en uitlaatdemper ingedeukt. Motor rookt blauw bij optrekken, koppeling grijpt hoog aan. Distributieriem vervangen bij 161.200 km, geen facturen aanwezig.",
    expectedLv:
      "Tehniskā apskate (APK) derīga līdz 14-03-2027. NAP: nobraukuma rādījumi loģiski. Bojājumi automašīnas apakšā: apakšas aizsargplāksne ieplīsusi un izpūtēja trokšņa slāpētājs iespiests. Paātrinoties dzinējs laiž zilus dūmus, sajūgs satver tikai pedāļa gājiena augšdaļā. Zobsiksna nomainīta ar 161 200 km nobraukumu, rēķinu nav.",
    mustContain: ["Tehniskā apskate (APK)", "14-03-2027", "nobraukuma rādījumi loģiski", "automašīnas apakšā", "ieplīsusi", "zilus dūmus", "sajūgs satver", "Zobsiksna", "161 200 km", "rēķinu nav"],
    mustNotContain: ["saplēst", "ķēde", "pie 161"],
  },
  {
    id: "p4-fr-ct",
    from: "fr",
    style: "BCA FR",
    source:
      "Contrôle technique : contre-visite pour défaut de freinage AR et fuite d'huile moteur. Boîte auto : à-coups au passage 1-2 à froid. Carrosserie : choc AVG réparé, écart de teinte sur aile AVG. CT à refaire par l'acheteur. 2e main, 187 450 km non garantis.",
    expectedLv:
      "Tehniskā apskate: nozīmēta atkārtota apskate aizmugurējo bremžu darbības defekta un dzinēja eļļas noplūdes dēļ. Automātiskā ātrumkārba: aukstā stāvoklī, pārslēdzoties no 1. uz 2. pārnesumu, jūtami rāvieni. Virsbūve: trieciena bojājums priekšā kreisajā pusē salabots, priekšējam kreisajam spārnam atšķiras krāsas tonis. Tehniskā apskate pircējam jāveic no jauna. 2. īpašnieks, 187 450 km - nobraukums nav garantēts.",
    mustContain: ["atkārtota apskate", "aizmugurējo bremžu", "eļļas noplūdes", "no 1. uz 2. pārnesumu", "rāvieni", "priekšā kreisajā pusē salabots", "krāsas tonis", "2. īpašnieks", "187 450 km", "nav garantēts"],
    mustNotContain: ["pretvizīt", "otrā roka", "AVG", "otrās rokas"],
  },
  {
    id: "p5-de-hagel",
    from: "de",
    style: "BCA",
    source:
      "Hagelschaden an Dach und Motorhaube (ca. 40 Dellen), Steinschläge Front, WSS gerissen. Innenraum: Fahrersitz Wange durchgescheuert, Himmel löst sich, Geruch nach Feuchtigkeit - Wassereintritt Kofferraum vermutet. Klima ohne Funktion, Standheizung nicht geprüft. Tacho 211.870 km abgelesen, Laufleistung nicht belegbar.",
    expectedLv:
      "Krusas bojājumi jumtam un motora pārsegam (apm. 40 iespiedumi), priekšpusē akmeņu sitienu pēdas, vējstikls ieplīsis. Salons: vadītāja sēdekļa sānu balsts izberzts cauri, griestu apdare atlīmējas, jūtama mitruma smaka - ir aizdomas par ūdens iekļūšanu bagāžas nodalījumā. Kondicionieris nedarbojas, autonomais apsildītājs nav pārbaudīts. Odometra rādījums 211 870 km, nobraukumu nav iespējams apliecināt ar dokumentiem.",
    mustContain: ["Krusas bojājumi", "40 iespiedumi", "akmeņu sitienu pēdas", "vējstikls ieplīsis", "griestu apdare", "aizdomas", "Kondicionieris nedarbojas", "apsildītājs nav pārbaudīts", "211 870 km", "nav iespējams apliecināt"],
    mustNotContain: ["debes", "WSS", "šķemb", "apsildītājs nedarbojas"],
  },
];
