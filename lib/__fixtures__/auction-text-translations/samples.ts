/**
 * Izsoļu aprakstu tulkošanas paraugi (02.12, Nils): vācu / holandiešu / franču pārdevēju teksti AUTO1, Openlane,
 * BCA, Autobid stilā ar GAIDĀMO tulkojumu - dabiska auto tehniķa latviešu valoda, ne burtisks tulkojums.
 * Nils tos pārbaudīs ar atsevišķu pārbaudītāju; testos tie ir AI atbildes mock un kvalitātes atskaites punkts.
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
};

export const AUCTION_TEXT_TRANSLATION_SAMPLES: readonly AuctionTextTranslationSample[] = [
  {
    id: "de-kurven",
    from: "de",
    style: "AUTO1",
    source: "Wenn man um Kurven fährt, hört man ein Klackern von vorne links. Motorkontrollleuchte leuchtet. Fahrzeug wurde nicht Probe gefahren.",
    expectedLv: "Braucot pagriezienos, priekšā kreisajā pusē dzirdama klabēšana. Deg dzinēja kontrollampiņa. Testa brauciens ar automašīnu nav veikts.",
    mustContain: ["pagriezienos", "priekšā kreisajā pusē", "dzinēja kontrollampiņa", "Testa brauciens"],
  },
  {
    id: "de-getriebe",
    from: "de",
    style: "AUTO1",
    source: "Getriebe schaltet verzögert vom 2. in den 3. Gang, Kupplung rutscht beim Anfahren. Serviceheft vorhanden, letzter Service bei 142.300 km.",
    expectedLv:
      "Ātrumkārba no 2. uz 3. pārnesumu pārslēdzas ar aizkavi, uzsākot braukšanu, sajūgs slīd. Servisa grāmatiņa ir, pēdējā apkope veikta pie 142 300 km.",
    mustContain: ["Ātrumkārba", "pārnesumu", "sajūgs slīd", "Servisa grāmatiņa", "142 300 km"],
  },
  {
    id: "de-steinschlag",
    from: "de",
    style: "Autobid",
    source: "Steinschlag in der Windschutzscheibe im Sichtfeld des Fahrers, Stoßstange hinten mehrfach lackiert, Kratzer an der Beifahrertür.",
    expectedLv:
      "Vējstiklā vadītāja redzes laukā akmens šķemba, aizmugurējais buferis vairākkārt pārkrāsots, skrāpējums priekšējā pasažiera durvīs.",
    mustContain: ["Vējstiklā", "akmens šķemba", "aizmugurējais buferis", "pārkrāsots", "skrāpējums"],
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
      "Iedarbinot aukstu dzinēju, dzirdama tikšķēšana; eļļas noplūde pie eļļas kartera. Kondicionieris nepūš aukstu gaisu.",
    mustContain: ["aukstu dzinēju", "tikšķēšana", "eļļas noplūde", "Kondicionieris"],
  },
  {
    id: "nl-krassen",
    from: "nl",
    style: "BCA NL",
    source: "Diverse krassen en deuken rondom, voorbumper gescheurd, linker koplamp beschadigd. Reservesleutel ontbreekt.",
    expectedLv:
      "Visapkārt vairāki skrāpējumi un iespiedumi, priekšējais buferis ieplīsis, kreisais priekšējais lukturis bojāts. Rezerves atslēgas nav.",
    mustContain: ["skrāpējumi", "iespiedumi", "priekšējais buferis", "kreisais priekšējais lukturis", "Rezerves atslēgas nav"],
  },
  {
    id: "fr-roulement",
    from: "fr",
    style: "Openlane FR",
    source: "Voyant moteur allumé, bruit de roulement à l'arrière gauche. Embrayage en fin de vie. Véhicule vendu en l'état, sans garantie.",
    expectedLv:
      "Deg dzinēja kontrollampiņa, aizmugurē kreisajā pusē dzirdams gultņa troksnis. Sajūgs gandrīz nokalpojis. Automašīna tiek pārdota tāda, kāda ir, bez garantijas.",
    mustContain: ["dzinēja kontrollampiņa", "gultņa troksnis", "Sajūgs", "bez garantijas"],
  },
  {
    id: "fr-rayures",
    from: "fr",
    style: "BCA FR",
    source:
      "Rayures sur le pare-chocs avant et l'aile avant droite, jante avant gauche frottée. Carnet d'entretien présent, distribution remplacée à 120 000 km.",
    expectedLv:
      "Skrāpējumi uz priekšējā bufera un priekšējā labā spārna, priekšējam kreisajam diskam apmales skrāpējumi. Servisa grāmatiņa ir, gāzu sadales mehānisma piedziņa nomainīta pie 120 000 km.",
    mustContain: ["priekšējā bufera", "priekšējā labā spārna", "diskam", "Servisa grāmatiņa", "gāzu sadales", "120 000 km"],
  },
];
