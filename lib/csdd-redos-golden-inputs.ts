/**
 * CSDD RAW ievades ReDoS labojumu zelta salīdzināšanai (fiksācijas no testiem).
 */

import {
  ECSDD_NEW_FORMAT_DEREGISTERED,
  ECSDD_OLD_FORMAT_MEASUREMENTS,
  ECSDD_PAID_LAST_TA_ONLY_HEAD,
  ECSDD_TADATI_TOYOTA_LAST_ONLY,
} from "@/lib/csdd-bloki.fixtures";
import { BMW_640I_CSDD_RAW, PANAMERA_CSDD_RAW } from "@/lib/csdd-first-registration.fixtures";
import {
  ECSDD_RAW_LONG_HISTORY,
  ECSDD_RAW_LV_ABROAD,
} from "@/lib/vin-scan/__fixtures__/ecsdd-smartid-2026-11-26";

/** e.csdd salipušu defektu bloks (csdd-parsera-kludas-2026-11-23.test.ts). */
export const PARSERA_GLUED_DEFECT_TA = [
  "Tehnisko apskašu vēsture",
  "Apskates datums 15.06.2026",
  "Apskates tips pamatpārbaude",
  "Novērtējums 2 - Ar mēneša laikā labojamiem defektiem",
  "Kods Novērtējums Trūkumi vai bojājumi",
  "2.1.3.2Priekšējais tilts. Palielināta kreisā ārējā stūres",
  "šarnīra brīvkustība.",
  "5.3.3.12. tilts. Funkcionalitāti",
  "neietekmējošas balstrāmja deformācijas vai virspusēja korozija.",
  "1.1.14.22.tilts. Bremžu diska darba virsmas",
  "nodilums.",
  "Informācija sagatavota elektroniski 05.11.202619:31:30. Šobrīd dati var būt mainījušies.",
].join("\n");

/** Apraksti, kurus pārbauda GLUED_AXLE_DEFECT_IN_DESC_RE (backfill ceļš). */
export const GLUED_AXLE_DEFECT_IN_DESC_SAMPLES = [
  "Priekšējais tilts. Palielināta kreisā ārējā stūres šarnīra brīvkustība. 5.3.3.12. tilts. Funkcionalitāti neietekmējošas balstrāmja deformācijas vai virspusēja korozija. 1.1.14.22.tilts. Bremžu diska darba virsmas nodilums.",
  "Stāvbremze nedarbojas vienā pusē.",
  "5.3.4. 2 Priekšējais tilts. Palielināta brīvkustība.",
  "Parastais defekts bez salipuša ass koda.",
] as const;

/** e.csdd TCPDF ON8848 / KG982 (csdd-ecsdd-pdf.test.ts). */
export const ON8848_TCPDF = `
Reģistrācijas numursON8848
StatussNoņemts no uzskaites
Marka ModelisFORD RANGER
Pilna masa (kg)3270
Pašmasa (kg)2333
DegvielaDīzeļdegviela
VIN6FPPXXMJ2PMR24461
Izlaiduma gads2021
Iepriekšējās reģistrācijas valstsVĀCIJA
Transportlīdzekļa reģistrācija
19.05.2026 - Pirmā reģistrācija Latvijā
Pēdējā tehniskā apskate
TA datums10.06.2026
Nākošā TA17.06.2027
Odometra rādījums181076
Novērtējums0 - Teicamā tehniskā stāvoklī
Nobraukuma vēsture
Nobraukums, datums
181044- 19.05.2026
Tehnisko apskašu vēsture
Apskates datums19.05.2026
Apskates tipspamatpārbaude
Novērtējums2 - Ar mēneša laikā labojamiem defektiem
Atgāzu cietās daļiņas (cm
-3
):2000001
PiezīmesMērījuma vērtība pārsniedz mēriekārtas maksimālo
attēlojamo vērtību ( un gt; 2000000 cm-3).
 Kods Novērtējums Trūkumi vai bojājumi
8.2.2.3.2Cieto daļiņu koncentrācija
dīzeļmotoru atgāzēs pārsniedz
pieļaujamo vērtību.
4.6.1.2Nedeg atpakaļgaitas lukturis
(lukturi).
4.3.1.2Nedeg labais bremžu lukturis.
4.3.2.2Prasībām neatbilstošs S3 kategorijas
bremžu lukturu slēgums.
Informācija sagatavota elektroniski 14.08.2026 19:09:27.
`;

export const KG982_TCPDF = `
Reģistrācijas numursKG982
StatussUzskaitē
Marka ModelisMERCEDES BENZ E220
Pilna masa (kg)2360
Pašmasa (kg)1810
DegvielaDīzeļdegviela
Iepriekšējās reģistrācijas valstsVĀCIJA
Transportlīdzekļa reģistrācija
 No 22/01/20163 īpašnieki
22.01.2016 - Pirmā reģistrācija Latvijā
22.02.2016 - Īpašnieka maiņa
20.01.2017 - Īpašnieka maiņa
Pēdējā tehniskā apskate
TA datums30.12.2025
Nākošā TA12.01.2027
Odometra rādījums274726
Novērtējums1 - Ar pieļaujamiem defektiem
Nobraukuma vēsture
Nobraukums, datums
274516- 16.12.2025269950- 04.12.2024269457- 12.11.2024180108- 27.01.20161 / 5
Tehnisko apskašu vēsture
Apskates datums16.12.2025
Apskates tipspamatpārbaude
Novērtējums2 - Ar mēneša laikā labojamiem defektiem
Dūmainības koeficients (m
-1
):0.58
PiezīmesStāvbremzes bremzēšanas efektivitāte pietiekoša.
 Kods Novērtējums Trūkumi vai bojājumi
5.3.4.2Priekšējais tilts. Palielināta
brīvkustība balstiekārtas šarnīrā.
Kreisais augšējais šarnīrs.
3.2.1Redzamību vai izturību būtiski
neietekmējoši stiklojuma bojājumi.
6.2.1.1Virsbūves stiprību un citus
satiksmes dalībniekus neapdraudoši
korozijas bojājumi
Apskates datums04.12.2024
Apskates tipsatkārtota pārbaude
Novērtējums1 - Ar pieļaujamiem defektiem
 Kods Novērtējums Trūkumi vai bojājumi
8.4.1.1Neveidojot piles, sūcas eļļa no
motora (transmisijas).
Apskates datums27.01.2016
Apskates tipspamatpārbaude
Novērtējums2 - Ar mēneša laikā labojamiem defektiem
 Kods Novērtējums Trūkumi vai bojājumi
5032Nepietiekams riepu protektora dziļums.
Informācija sagatavota elektroniski 31.05.2026 11:56:58.
`;

/**
 * RAW ievades `GLUED_AXLE_DEFECT_RE` ceļam (kā backfill: normalizeCsddRawText, tad test).
 */
export const GLUED_AXLE_DEFECT_RAW_INPUTS: { id: string; raw: string }[] = [
  { id: "parsera-glued-ta", raw: PARSERA_GLUED_DEFECT_TA },
  { id: "on8848-tcpdf", raw: ON8848_TCPDF },
  { id: "kg982-tcpdf", raw: KG982_TCPDF },
  { id: "ecsdd-long-history", raw: ECSDD_RAW_LONG_HISTORY },
  {
    id: "normalized-line-glued-axle",
    raw: "Kods Novērtējums Trūkumi\n5.3.3. 1 2. tilts. Funkcionalitāti.",
  },
  {
    id: "normalized-line-standard-axle",
    raw: "Kods Novērtējums Trūkumi\n5.3.4. 2 Priekšējais tilts. Palielināta brīvkustība.",
  },
];

export const CSDD_NORMALIZE_GOLDEN_INPUTS: { id: string; raw: string }[] = [
  { id: "on8848-tcpdf", raw: ON8848_TCPDF },
  { id: "kg982-tcpdf", raw: KG982_TCPDF },
  { id: "parsera-glued-ta", raw: PARSERA_GLUED_DEFECT_TA },
  { id: "ecsdd-new-format-deregistered", raw: ECSDD_NEW_FORMAT_DEREGISTERED },
  { id: "ecsdd-old-format-measurements", raw: ECSDD_OLD_FORMAT_MEASUREMENTS },
  { id: "ecsdd-tadati-toyota", raw: ECSDD_TADATI_TOYOTA_LAST_ONLY },
  { id: "ecsdd-paid-last-ta-head", raw: ECSDD_PAID_LAST_TA_ONLY_HEAD },
  { id: "bmw-640i-csdd", raw: BMW_640I_CSDD_RAW },
  { id: "panamera-csdd", raw: PANAMERA_CSDD_RAW },
  { id: "ecsdd-lv-abroad", raw: ECSDD_RAW_LV_ABROAD },
  { id: "ecsdd-long-history", raw: ECSDD_RAW_LONG_HISTORY },
  { id: "degviela-unstick", raw: "DegvielaDīzeļdegviela" },
  { id: "degvielas-veids-repair", raw: "Degvielas veids:\tBenzīns\nDegvielas patēriņš:\t7.1" },
];