/**
 * Dīlera transportlīdzekļa vispārīgās vērtības (kārba, virsbūve, piedziņa, degviela,
 * krāsa, salons) → atskaites valoda. Modeļa nosaukumus, VIN un rūpnīcas kodus neatskār.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { translateDealerVehicleCodeLv } from "@/lib/dealer-vehicle-code-lv";
import { normalizeCountryName } from "@/lib/country-names-lv";
import type { OutvinVehicleInfo } from "@/lib/outvin-dealer-types";

type LangMap = Record<ClientReportLang, string>;

const EXACT: { keys: string[]; out: LangMap }[] = [
  {
    keys: [
      "automatic",
      "automatik",
      "automatiskā",
      "automātiskā",
      "автоматическая",
      "aut",
      "autom",
      "automat",
    ],
    out: { lv: "automātiskā", en: "automatic", ru: "автоматическая", de: "Automatik" },
  },
  {
    keys: [
      "automatic transmission",
      "automatic gearbox",
      "automatikgetriebe",
      "automātiskā ātrumkārba",
      "автоматическая коробка",
    ],
    out: {
      lv: "automātiskā ātrumkārba",
      en: "automatic transmission",
      ru: "автоматическая коробка передач",
      de: "Automatikgetriebe",
    },
  },
  {
    // «MANU» - VW dīlera saīsinājums (27.11, WVWZZZ3CZNE054721).
    keys: [
      "manual",
      "manu",
      "mech",
      "schaltgetriebe",
      "mehāniskā",
      "manuālā",
      "manuāla",
      "manuāls",
      "механическая",
    ],
    // 03.12 (Nils, «Tulkot visu klientam»): «Manual» -> «Manuālā» (tāpat kā CheckCar vārdnīcā).
    out: { lv: "manuālā", en: "manual", ru: "механическая", de: "Schaltgetriebe" },
  },
  {
    keys: ["manual transmission", "manual gearbox", "mehāniskā ātrumkārba", "manuālā ātrumkārba", "механическая коробка"],
    out: {
      lv: "manuālā ātrumkārba",
      en: "manual transmission",
      ru: "механическая коробка передач",
      de: "Schaltgetriebe",
    },
  },
  {
    keys: [
      "7-speed automatic dual-clutch transmission",
      "7 speed automatic dual clutch transmission",
      "7-pakāpju automātiskā divsajūgu",
    ],
    out: {
      lv: "7 pakāpju automātiskā divsajūgu ātrumkārba",
      en: "7-speed automatic dual-clutch transmission",
      ru: "7-ступенчатая автоматическая коробка с двумя сцеплениями",
      de: "7-Gang-Doppelkupplungsgetriebe",
    },
  },
  {
    keys: [
      "continuously variable",
      "continuously variable transmission",
      "continuously variable (cvt)",
      "continuously variable transmission (cvt)",
      "cvt",
      "variators",
      "variators (cvt)",
      "вариатор",
      "stufenlos",
      "stufenloses getriebe",
    ],
    out: {
      lv: "Variators (CVT)",
      en: "continuously variable (CVT)",
      ru: "вариатор (CVT)",
      de: "stufenloses Getriebe (CVT)",
    },
  },
  {
    keys: [
      "dual-clutch",
      "dual clutch",
      "dual-clutch transmission",
      "dual clutch transmission",
      "dct",
      "dsg",
      "doppelkupplung",
      "doppelkupplungsgetriebe",
      "robotizētā ar divkāršu sajūgu (dsg)",
    ],
    out: {
      lv: "robotizētā ar divkāršu sajūgu (DSG)",
      en: "dual-clutch (DSG)",
      ru: "роботизированная с двумя сцеплениями (DSG)",
      de: "Doppelkupplungsgetriebe (DSG)",
    },
  },
  {
    keys: ["divsajūgu"],
    out: { lv: "divsajūgu", en: "dual-clutch", ru: "с двумя сцеплениями", de: "Doppelkupplung" },
  },
  {
    keys: ["sequential", "sequential gearbox", "sequentielle", "sekvenciālā"],
    out: { lv: "sekvenciālā", en: "sequential", ru: "секвентальная", de: "sequenziell" },
  },
  {
    keys: [
      "front-wheel drive",
      "front wheel drive",
      "fwd",
      "front",
      "priekšējā piedziņa",
      "priekšpiedziņa",
      "priekšējo riteņu piedziņa",
      "передний привод",
      "vorderradantrieb",
    ],
    out: {
      lv: "priekšpiedziņa",
      en: "front-wheel drive",
      ru: "передний привод",
      de: "Vorderradantrieb",
    },
  },
  {
    keys: [
      "rear-wheel drive",
      "rear wheel drive",
      "rwd",
      "heck",
      "aizmugurējā piedziņa",
      "aizmugurpiedziņa",
      "aizmugures piedziņa",
      "aizmugurējo riteņu piedziņa",
      "задний привод",
      "hinterradantrieb",
    ],
    out: {
      lv: "aizmugures piedziņa",
      en: "rear-wheel drive",
      ru: "задний привод",
      de: "Hinterradantrieb",
    },
  },
  {
    keys: [
      "all-wheel drive",
      "all wheel drive",
      "four-wheel drive",
      "four wheel drive",
      "4 wheel drive",
      "4-wheel drive",
      "awd",
      "4wd",
      "4x4",
      "allr",
      "pilnpiedziņa",
      "полный привод",
      "allradantrieb",
    ],
    out: { lv: "pilnpiedziņa", en: "all-wheel drive", ru: "полный привод", de: "Allradantrieb" },
  },
  {
    keys: ["coupe", "coupé", "kupeja", "купе"],
    out: { lv: "kupeja", en: "coupe", ru: "купе", de: "Coupé" },
  },
  {
    keys: ["sedan", "saloon", "limousine", "lim", "sedans", "stufenheck", "седан"],
    out: { lv: "sedans", en: "sedan", ru: "седан", de: "Limousine" },
  },
  {
    keys: ["estate", "wagon", "touring", "tou", "univers", "universālis", "универсал", "kombi"],
    out: { lv: "universālis", en: "estate", ru: "универсал", de: "Kombi" },
  },
  {
    keys: ["suv", "sav", "apvidus", "внедорожник", "geländewagen"],
    // „Apvidus” viens pats ir īpašības vārds bez lietvārda (Nils 22.11) - „apvidus auto (SUV)”.
    out: { lv: "apvidus auto (SUV)", en: "SUV", ru: "внедорожник", de: "SUV" },
  },
  {
    keys: ["off-road vehicle", "off road vehicle", "offroad vehicle", "apvidus auto"],
    out: { lv: "Apvidus auto", en: "off-road vehicle", ru: "внедорожник", de: "Geländewagen" },
  },
  {
    keys: ["hatchback", "hečbeks", "хэтчбек"],
    out: { lv: "hečbeks", en: "hatchback", ru: "хэтчбек", de: "Schrägheck" },
  },
  {
    keys: ["petrol", "gasoline", "benzin", "benzīns", "бензин"],
    out: { lv: "benzīns", en: "petrol", ru: "бензин", de: "Benzin" },
  },
  {
    keys: ["diesel", "dīzelis", "дизель"],
    out: { lv: "dīzelis", en: "diesel", ru: "дизель", de: "Diesel" },
  },
  {
    keys: ["hybrid", "hibrīds", "гибрид"],
    out: { lv: "hibrīds", en: "hybrid", ru: "гибрид", de: "Hybrid" },
  },
  {
    keys: ["electric", "elektro", "электрический", "elektroantrieb"],
    out: { lv: "elektrisks", en: "electric", ru: "электрический", de: "Elektro" },
  },
  // 26.11 (WDD2122931A366915): Ziemeļvalstu / DE / NL reģistru virsbūves vārdi («Virsbūve: Personbil»).
  {
    keys: ["personbil", "pkw", "personenkraftwagen", "personenwagen", "personenauto", "passenger car", "vieglais automobilis", "легковой автомобиль"],
    out: { lv: "vieglais automobilis", en: "passenger car", ru: "легковой автомобиль", de: "Pkw" },
  },
  {
    keys: ["stationcar", "stationsvogn", "stasjonsvogn", "stationwagen", "stationwagon", "station wagon", "herrgårdsvagn"],
    out: { lv: "universālis", en: "estate", ru: "универсал", de: "Kombi" },
  },
  {
    keys: ["halvkombi", "kombikupé", "kombi coupé", "kombicoupé", "fließheck", "schrägheck"],
    out: { lv: "hečbeks", en: "hatchback", ru: "хэтчбек", de: "Schrägheck" },
  },
  {
    keys: ["cabriolet", "kabriolet", "cabrio", "convertible", "kabriolets", "кабриолет"],
    out: { lv: "kabriolets", en: "convertible", ru: "кабриолет", de: "Cabriolet" },
  },
  {
    keys: ["varebil", "varevogn", "skåpbil", "lieferwagen", "kastenwagen", "bestelwagen", "bestelauto", "furgons", "фургон"],
    out: { lv: "furgons", en: "van", ru: "фургон", de: "Kastenwagen" },
  },
  {
    keys: ["flerbrugskøretøj", "fleksibil", "großraumlimousine", "mpv", "monovolume", "minivan", "minivens", "минивэн"],
    out: { lv: "minivens", en: "MPV", ru: "минивэн", de: "Van" },
  },
  {
    keys: ["left-hand drive", "left hand drive", "lhd", "ll", "kreisā stūre", "левый руль", "linkslenker"],
    out: { lv: "kreisā stūre", en: "left-hand drive", ru: "левый руль", de: "Linkslenker" },
  },
  {
    keys: ["right-hand drive", "right hand drive", "rhd", "rl", "labā stūre", "правый руль", "rechtslenker"],
    out: { lv: "labā stūre", en: "right-hand drive", ru: "правый руль", de: "Rechtslenker" },
  },
  // 03.12 («Tulkot visu klientam»): ražotāju piedziņas sistēmu nosaukumi paliek iekavās, vārds - latviski.
  {
    keys: ["xdrive"],
    out: { lv: "pilnpiedziņa (xDrive)", en: "all-wheel drive (xDrive)", ru: "полный привод (xDrive)", de: "Allradantrieb (xDrive)" },
  },
  {
    keys: ["quattro"],
    out: { lv: "pilnpiedziņa (quattro)", en: "all-wheel drive (quattro)", ru: "полный привод (quattro)", de: "Allradantrieb (quattro)" },
  },
  {
    keys: ["4matic", "4 matic"],
    out: { lv: "pilnpiedziņa (4MATIC)", en: "all-wheel drive (4MATIC)", ru: "полный привод (4MATIC)", de: "Allradantrieb (4MATIC)" },
  },
  {
    keys: ["2wd", "4x2"],
    out: { lv: "divu riteņu piedziņa", en: "two-wheel drive", ru: "привод на два колеса", de: "Zweiradantrieb" },
  },
  // Virsbūve (OneAuto / VIN dekodētājs / TheCarApi / CheckThisReg).
  {
    keys: ["estate/wagon", "wagon/avant", "avant", "station-wagon", "combi", "break"],
    out: { lv: "universālis", en: "estate", ru: "универсал", de: "Kombi" },
  },
  {
    keys: ["van", "panel van", "box body", "closed body"],
    out: { lv: "furgons", en: "van", ru: "фургон", de: "Kastenwagen" },
  },
  {
    keys: ["box body/mpv"],
    out: { lv: "furgons/minivens", en: "van/MPV", ru: "фургон/минивэн", de: "Kastenwagen/Van" },
  },
  {
    keys: ["pickup", "pick-up", "pick up", "pickup truck", "pikaps"],
    out: { lv: "pikaps", en: "pickup", ru: "пикап", de: "Pick-up" },
  },
  {
    keys: ["bus", "buss", "minibus", "autobuss"],
    out: { lv: "autobuss", en: "bus", ru: "автобус", de: "Bus" },
  },
  {
    keys: ["crossover", "krosoveris"],
    out: { lv: "krosoveris", en: "crossover", ru: "кроссовер", de: "Crossover" },
  },
  {
    keys: ["limo", "saloon/sedan", "sedan/saloon"],
    out: { lv: "sedans", en: "sedan", ru: "седан", de: "Limousine" },
  },
  {
    keys: ["jeep"],
    out: { lv: "apvidus auto", en: "off-road vehicle", ru: "внедорожник", de: "Geländewagen" },
  },
  // Stūre.
  {
    keys: ["left", "left-hand steering", "left hand steering", "left side", "links", "kreisā", "kreisā puse", "stūre kreisajā pusē", "kreisās puses stūre"],
    out: { lv: "kreisā stūre", en: "left-hand drive", ru: "левый руль", de: "Linkslenker" },
  },
  {
    keys: ["right", "right-hand steering", "right hand steering", "right side", "rechts", "labā", "labā puse", "stūre labajā pusē", "labās puses stūre"],
    out: { lv: "labā stūre", en: "right-hand drive", ru: "правый руль", de: "Rechtslenker" },
  },
  // Transportlīdzekļa tips (ES kategorijas).
  {
    keys: ["m1", "m1g"],
    out: { lv: "vieglais automobilis (M1)", en: "passenger car (M1)", ru: "легковой автомобиль (M1)", de: "Pkw (M1)" },
  },
  {
    keys: ["n1", "n1g"],
    out: { lv: "kravas automobilis (N1)", en: "light commercial vehicle (N1)", ru: "грузовой автомобиль (N1)", de: "Leichtes Nutzfahrzeug (N1)" },
  },
  {
    keys: ["n2"],
    out: { lv: "kravas automobilis (N2)", en: "truck (N2)", ru: "грузовой автомобиль (N2)", de: "Lkw (N2)" },
  },
  {
    keys: ["n3"],
    out: { lv: "kravas automobilis (N3)", en: "truck (N3)", ru: "грузовой автомобиль (N3)", de: "Lkw (N3)" },
  },
  {
    keys: ["m2", "m3"],
    out: { lv: "autobuss", en: "bus", ru: "автобус", de: "Bus" },
  },
];

const TOKEN: { re: RegExp; out: LangMap }[] = [
  // Salikumi vispirms (citādi „Āda combination”, „Balts PEARL” - jaukts EN/LV, Nils 22.11).
  {
    re: /\b(?:leather|leder) combination\b|\blederkombination\b/gi,
    out: { lv: "ādas kombinācija", en: "leather combination", ru: "комбинированная кожа", de: "Lederkombination" },
  },
  { re: /\bcombination\b/gi, out: { lv: "kombinācija", en: "combination", ru: "комбинация", de: "Kombination" } },
  {
    re: /\bwhite pearl\b|\bpearl white\b/gi,
    out: { lv: "perlamutra balts", en: "pearl white", ru: "белый перламутр", de: "Perlweiß" },
  },
  { re: /\bpearl(?:escent)?\b/gi, out: { lv: "perlamutra", en: "pearl", ru: "перламутр", de: "Perleffekt" } },
  { re: /\bmetallic(?:lack)?\b/gi, out: { lv: "metāliskā", en: "metallic", ru: "металлик", de: "Metallic" } },
  { re: /\bleder\b/gi, out: { lv: "āda", en: "leather", ru: "кожа", de: "Leder" } },
  { re: /\bzimt-?braun\b/gi, out: { lv: "kanēļbrūns", en: "cinnamon brown", ru: "коричный", de: "zimtbraun" } },
  { re: /\bschwarz\b/gi, out: { lv: "melns", en: "black", ru: "чёрный", de: "schwarz" } },
  { re: /\banthrazit\b/gi, out: { lv: "antracīts", en: "anthracite", ru: "антрацит", de: "Anthrazit" } },
  { re: /\bfabric\b/gi, out: { lv: "audums", en: "fabric", ru: "ткань", de: "Stoff" } },
  { re: /\bimitation leather\b/gi, out: { lv: "mākslīgā āda", en: "imitation leather", ru: "искусственная кожа", de: "Kunstleder" } },
  { re: /\bmicrofiber\b/gi, out: { lv: "mikrošķiedra", en: "microfiber", ru: "микрофибра", de: "Mikrofaser" } },
  { re: /\bleather\b/gi, out: { lv: "āda", en: "leather", ru: "кожа", de: "Leder" } },
  { re: /\bstandard finish\b/gi, out: { lv: "standarta apdare", en: "standard finish", ru: "стандартное покрытие", de: "Standardlackierung" } },
  { re: /\banthracite\b/gi, out: { lv: "antracīts", en: "anthracite", ru: "антрацит", de: "Anthrazit" } },
  { re: /\bnight black\b/gi, out: { lv: "nakts melns", en: "night black", ru: "ночной чёрный", de: "Nachtschwarz" } },
  { re: /\bblack\b/gi, out: { lv: "melns", en: "black", ru: "чёрный", de: "schwarz" } },
  { re: /\bwhite\b/gi, out: { lv: "balts", en: "white", ru: "белый", de: "weiß" } },
  { re: /\bgrey\b|\bgray\b/gi, out: { lv: "pelēks", en: "grey", ru: "серый", de: "grau" } },
  { re: /\bsilver\b/gi, out: { lv: "sudrabs", en: "silver", ru: "серебристый", de: "silber" } },
  { re: /\bblue\b/gi, out: { lv: "zils", en: "blue", ru: "синий", de: "blau" } },
  { re: /\bred\b/gi, out: { lv: "sarkans", en: "red", ru: "красный", de: "rot" } },
  { re: /\bgreen\b/gi, out: { lv: "zaļš", en: "green", ru: "зелёный", de: "grün" } },
  { re: /\bbrown\b/gi, out: { lv: "brūns", en: "brown", ru: "коричневый", de: "braun" } },
  { re: /\bbeige\b/gi, out: { lv: "bežs", en: "beige", ru: "бежевый", de: "beige" } },
  { re: /\borange\b/gi, out: { lv: "oranžs", en: "orange", ru: "оранжевый", de: "orange" } },
  { re: /\byellow\b/gi, out: { lv: "dzeltens", en: "yellow", ru: "жёлтый", de: "gelb" } },
  { re: /\b(\d{1,2})[- ]speed\b/gi, out: { lv: "$1 pakāpju", en: "$1-speed", ru: "$1-ступенчатая", de: "$1-Gang" } },
  { re: /\bdual-clutch\b|\bdual clutch\b/gi, out: { lv: "divsajūgu", en: "dual-clutch", ru: "с двумя сцеплениями", de: "Doppelkupplung" } },
  { re: /\bautomatic\b/gi, out: { lv: "automātiskā", en: "automatic", ru: "автоматическая", de: "Automatik" } },
  { re: /\bmanual\b/gi, out: { lv: "manuālā", en: "manual", ru: "механическая", de: "Schaltgetriebe" } },
  { re: /\btransmission\b|\bgear ?box\b/gi, out: { lv: "ātrumkārba", en: "transmission", ru: "коробка передач", de: "Getriebe" } },
  { re: /\bcoupe\b|\bcoupé\b/gi, out: { lv: "kupeja", en: "coupe", ru: "купе", de: "Coupé" } },
];

/**
 * 03.12 («Tulkot visu klientam»): laukam specifiski vārdi ātrumkārbai, piedziņai, virsbūvei, stūrei. Tikai savai
 * lauku grupai, lai „Touring”, „Sport” u.c. neskartu krāsas / salona / modeļa tekstus. Zīmolu nosaukumi
 * (Steptronic, quattro, xDrive, 4MATIC, S tronic) netiek tulkoti.
 */
type SpecGroup = "transmission" | "drive" | "body" | "steering";
const DRIVE_TOKEN: { re: RegExp; out: LangMap }[] = [
  { re: /\bpermanent (?:all|four)[- ]wheel drive\b/gi, out: { lv: "pastāvīgā pilnpiedziņa", en: "permanent all-wheel drive", ru: "постоянный полный привод", de: "permanenter Allradantrieb" } },
  { re: /\b(?:all|four|4)[- ]wheel drive\b|\bawd\b|\b4wd\b/gi, out: { lv: "pilnpiedziņa", en: "all-wheel drive", ru: "полный привод", de: "Allradantrieb" } },
  { re: /\bfront[- ]wheel drive\b/gi, out: { lv: "priekšpiedziņa", en: "front-wheel drive", ru: "передний привод", de: "Vorderradantrieb" } },
  { re: /\brear[- ]wheel drive\b/gi, out: { lv: "aizmugures piedziņa", en: "rear-wheel drive", ru: "задний привод", de: "Hinterradantrieb" } },
];
const SPEC_TOKEN: Record<SpecGroup, { re: RegExp; out: LangMap }[]> = {
  transmission: [
    { re: /\bcontinuously variable(?: transmission)?(?: \(cvt\))?|\bcvt\b/gi, out: { lv: "variators (CVT)", en: "continuously variable (CVT)", ru: "вариатор (CVT)", de: "stufenloses Getriebe (CVT)" } },
    { re: /\belectric transmission\b/gi, out: { lv: "elektriskā ātrumkārba", en: "electric transmission", ru: "электрическая трансмиссия", de: "Elektrogetriebe" } },
    { re: /\bauto trans\b/gi, out: { lv: "automātiskā ātrumkārba", en: "automatic transmission", ru: "автоматическая коробка передач", de: "Automatikgetriebe" } },
    { re: /\bsequential\b/gi, out: { lv: "sekvenciālā", en: "sequential", ru: "секвентальная", de: "sequenziell" } },
    { re: /\bsport\b/gi, out: { lv: "sporta", en: "sport", ru: "спортивная", de: "Sport" } },
    { re: /\bwith gearshift paddles\b/gi, out: { lv: "ar stūres pārslēgšanas lāpstiņām", en: "with gearshift paddles", ru: "с подрулевыми лепестками", de: "mit Schaltwippen" } },
    { re: /\bseven-speed\b/gi, out: { lv: "7 pakāpju", en: "7-speed", ru: "7-ступенчатая", de: "7-Gang" } },
    { re: /\bfor (?:four|all)[- ]wheel drive(?: vehicles?)?\b/gi, out: { lv: "pilnpiedziņas auto", en: "for all-wheel drive", ru: "для полноприводных авто", de: "für Allradantrieb" } },
    { re: /\bfor front[- ]wheel drive(?: vehicles?)?\b/gi, out: { lv: "priekšpiedziņas auto", en: "for front-wheel drive", ru: "для переднеприводных авто", de: "für Frontantrieb" } },
    { re: /\bfor rear[- ]wheel drive(?: vehicles?)?\b/gi, out: { lv: "aizmugures piedziņas auto", en: "for rear-wheel drive", ru: "для заднеприводных авто", de: "für Hinterradantrieb" } },
    { re: /\bdct\b/gi, out: { lv: "divsajūgu (DCT)", en: "dual-clutch (DCT)", ru: "с двумя сцеплениями (DCT)", de: "Doppelkupplung (DCT)" } },
    { re: /\bt\/m\b/gi, out: { lv: "ātrumkārba", en: "transmission", ru: "коробка передач", de: "Getriebe" } },
    { re: /\b2wd\b/gi, out: { lv: "divu riteņu piedziņa", en: "two-wheel drive", ru: "привод на два колеса", de: "Zweiradantrieb" } },
    ...DRIVE_TOKEN,
  ],
  drive: [
    ...DRIVE_TOKEN,
    { re: /\b2wd\b|\b4x2\b/gi, out: { lv: "divu riteņu piedziņa", en: "two-wheel drive", ru: "привод на два колеса", de: "Zweiradantrieb" } },
    { re: /\b4x4\b/gi, out: { lv: "pilnpiedziņa (4x4)", en: "all-wheel drive (4x4)", ru: "полный привод (4x4)", de: "Allradantrieb (4x4)" } },
  ],
  body: [
    { re: /\blong sedan\b/gi, out: { lv: "garais sedans", en: "long sedan", ru: "длинный седан", de: "Langlimousine" } },
    { re: /\b(?:saloon|sedan|limo)\b/gi, out: { lv: "sedans", en: "sedan", ru: "седан", de: "Limousine" } },
    { re: /\b(?:estate|station[- ]?wagon|wagon|touring|avant|kombi|combi)\b/gi, out: { lv: "universālis", en: "estate", ru: "универсал", de: "Kombi" } },
    { re: /\b(?:hatchback|hatch)\b/gi, out: { lv: "hečbeks", en: "hatchback", ru: "хэтчбек", de: "Schrägheck" } },
    { re: /\b(?:convertible|cabrio(?:let)?)\b/gi, out: { lv: "kabriolets", en: "convertible", ru: "кабриолет", de: "Cabriolet" } },
    { re: /\b(?:panel van|van)\b/gi, out: { lv: "furgons", en: "van", ru: "фургон", de: "Kastenwagen" } },
    { re: /\b(?:pick-?up)\b/gi, out: { lv: "pikaps", en: "pickup", ru: "пикап", de: "Pick-up" } },
    { re: /\bmpv\b|\bminivan\b/gi, out: { lv: "minivens", en: "MPV", ru: "минивэн", de: "Van" } },
    { re: /\bjeep\b/gi, out: { lv: "apvidus auto", en: "off-road vehicle", ru: "внедорожник", de: "Geländewagen" } },
    { re: /\bcrossover\b/gi, out: { lv: "krosoveris", en: "crossover", ru: "кроссовер", de: "Crossover" } },
    { re: /\bliftback\b/gi, out: { lv: "liftbeks", en: "liftback", ru: "лифтбек", de: "Fließheck" } },
    { re: /\b([MN]\d)\s+category\b/gi, out: { lv: "$1 kategorija", en: "$1 category", ru: "категория $1", de: "Klasse $1" } },
    { re: /\b(\d)[- ]doors?\b(?=\s+\p{L})/giu, out: { lv: "$1 durvju", en: "$1-door", ru: "$1-дверный", de: "$1-türig" } },
    { re: /\b(\d)[- ]doors?\b/gi, out: { lv: "$1 durvis", en: "$1 doors", ru: "$1 дверей", de: "$1 Türen" } },
  ],
  steering: [
    { re: /\s*\((?:L|R|Europe|EU)\)/gi, out: { lv: "", en: "", ru: "", de: "" } },
    { re: /^left(?:[- ]hand)?(?: (?:drive|steering))?$/i, out: { lv: "kreisā stūre", en: "left-hand drive", ru: "левый руль", de: "Linkslenker" } },
    { re: /^right(?:[- ]hand)?(?: (?:drive|steering))?$/i, out: { lv: "labā stūre", en: "right-hand drive", ru: "правый руль", de: "Rechtslenker" } },
  ],
};

const SPEC_GROUP_OF_FIELD: Record<string, SpecGroup> = {
  transmission: "transmission",
  drive: "drive",
  body: "body",
  vehicleType: "body",
  steeringSide: "steering",
};
const SPEC_FIELDS = new Set(Object.keys(SPEC_GROUP_OF_FIELD));

/** Zīmolu / sistēmu nosaukumi, kas paliek oriģinālā un nav „pustulkojums”. */
const KEEP_BRAND_WORDS = new Set(
  ["steptronic", "tiptronic", "geartronic", "multitronic", "powershift", "tronic", "xdrive", "sdrive", "quattro", "matic", "cross", "country", "sportback", "gran", "coupe", "tourer", "stronic"].map((w) => w),
);

function applySpecTokens(raw: string, lang: ClientReportLang, field: string | undefined): string {
  const group = field ? SPEC_GROUP_OF_FIELD[field] : undefined;
  if (!group) return raw;
  let t = raw;
  for (const row of SPEC_TOKEN[group]) t = t.replace(row.re, row.out[lang]);
  return t;
}

/** „Universālis/universālis” (Estate/Wagon) -> „universālis”. */
function dedupeSlashParts(raw: string): string {
  if (!/\//.test(raw)) return raw;
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const p of raw.split(/\s*\/\s*/)) {
    const k = p.trim().toLocaleLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    parts.push(p.trim());
  }
  return parts.join("/");
}

/**
 * 26.11 (WDD2122931A366915 «Krāsa: Svart»): krāsu vārdi zviedru, dāņu, norvēģu, vācu un nīderlandiešu valodā.
 * Tikai krāsas / salona laukiem (`translateColorLikeValue`), lai «rot», «sort» u.c. neskartu citus laukus.
 */
const COLOR_WORD = (words: string): RegExp => new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, "giu");
const COLOR_TOKEN: { re: RegExp; out: LangMap }[] = [
  { re: COLOR_WORD("svart|sort|schwarz|zwart"), out: { lv: "melns", en: "black", ru: "чёрный", de: "schwarz" } },
  { re: COLOR_WORD("vit|hvid|hvit|weiß|weiss|wit"), out: { lv: "balts", en: "white", ru: "белый", de: "weiß" } },
  { re: COLOR_WORD("grå|grau|grijs"), out: { lv: "pelēks", en: "grey", ru: "серый", de: "grau" } },
  { re: COLOR_WORD("silver|sølv|silber|zilver"), out: { lv: "sudrabs", en: "silver", ru: "серебристый", de: "silber" } },
  { re: COLOR_WORD("blå|blau|blauw"), out: { lv: "zils", en: "blue", ru: "синий", de: "blau" } },
  { re: COLOR_WORD("röd|rød|rot|rood"), out: { lv: "sarkans", en: "red", ru: "красный", de: "rot" } },
  { re: COLOR_WORD("grön|grøn|grønn|grün|groen"), out: { lv: "zaļš", en: "green", ru: "зелёный", de: "grün" } },
  { re: COLOR_WORD("brun|braun|bruin"), out: { lv: "brūns", en: "brown", ru: "коричневый", de: "braun" } },
  { re: COLOR_WORD("gul|gelb|geel"), out: { lv: "dzeltens", en: "yellow", ru: "жёлтый", de: "gelb" } },
  { re: COLOR_WORD("orange|oranje"), out: { lv: "oranžs", en: "orange", ru: "оранжевый", de: "orange" } },
  { re: COLOR_WORD("beige|beis"), out: { lv: "bežs", en: "beige", ru: "бежевый", de: "beige" } },
  { re: COLOR_WORD("lilla|violett|violet|paars"), out: { lv: "violets", en: "purple", ru: "фиолетовый", de: "violett" } },
  { re: COLOR_WORD("guld|gull|gold|goud"), out: { lv: "zelta", en: "gold", ru: "золотистый", de: "gold" } },
  { re: COLOR_WORD("sonderlackierung|special paint"), out: { lv: "speciālā krāsa", en: "special paint", ru: "специальная окраска", de: "Sonderlackierung" } },
  { re: COLOR_WORD("metallic|metallik|metalliclack|metalen"), out: { lv: "metāliskā", en: "metallic", ru: "металлик", de: "Metallic" } },
];

function applyColorTokens(raw: string, lang: ClientReportLang): string {
  let t = raw;
  for (const row of COLOR_TOKEN) t = t.replace(row.re, row.out[lang]);
  return t;
}

const CODE_RE = /^(?:[A-Z0-9][A-Z0-9./-]{1,14})$/;
const VIN_RE = /^[A-HJ-NPR-Z0-9]{11,17}$/i;
const DATE_RE = /^(?:\d{1,2}\.\d{1,2}\.\d{4}|\d{4}(?:-\d{2}(?:-\d{2})?)?)$/;
const KEEP_FIELDS = new Set<keyof OutvinVehicleInfo>([
  "model",
  "modelSeries",
  "vinCode",
  "engineCode",
  "engineNumber",
  "integrationLevel",
  "currentILevel",
  "developmentCode",
  "modelCode",
  "productionDate",
  "firstRegistration",
  "warrantyStartDate",
  "colorCode",
  "interiorCode",
  "displacement",
]);

function collapse(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function normKey(s: string): string {
  return collapse(s).toLowerCase().replace(/[’']/g, "").replace(/ё/g, "е");
}

function looksLikeCode(s: string): boolean {
  const t = collapse(s);
  if (!t) return true;
  if (DATE_RE.test(t) || VIN_RE.test(t)) return true;
  if (CODE_RE.test(t) && /\d/.test(t)) return true;
  return false;
}

/** Zirgspēku vienība jebkurā reģistrā: „Zs”, „zs”, „ZS”, „PS”, „ps”, „hp”, „HP”, „bhp”. kW netiek skarts. */
const HORSEPOWER_UNIT_RE = /(?<!\p{L})(?:zs|ps|b?hp)(?!\p{L})/giu;

/** „121 hp / 122 PS” - viena jauda divās vienībās; ZS / PS / л.с. ir metriskā (PS) vērtība. */
const HP_AND_PS_RE = /(\d+(?:[.,]\d+)?)\s*b?hp\s*\/\s*(\d+(?:[.,]\d+)?)\s*ps\b|(\d+(?:[.,]\d+)?)\s*ps\s*\/\s*(\d+(?:[.,]\d+)?)\s*b?hp\b/i;

function localizePower(raw: string, lang: ClientReportLang): string {
  let t = collapse(raw);
  // A21 (Business audits 23.11): „90 kW (121 ZS / 122 ZS)” -> „90 kW (122 ZS)” - latviski ZS ir metriskie PS.
  // Angliski paliek „hp” vērtība (citādi sanāk „121 hp / 122 hp”).
  t = t.replace(HP_AND_PS_RE, (_m, hp1, ps1, ps2, hp2) => (lang === "en" ? `${hp1 ?? hp2} hp` : `${ps1 ?? ps2} PS`));
  // „180 KW” / „180 kw” - SI vienība vienmēr „kW” (krieviski tālāk „кВт”).
  t = t.replace(/(?<!\p{L})kw(?!\p{L})/giu, "kW");
  if (lang === "lv") t = t.replace(HORSEPOWER_UNIT_RE, "ZS");
  if (lang === "ru") {
    t = t.replace(/(?<!\p{L})kW(?!\p{L})/gu, "кВт");
    t = t.replace(HORSEPOWER_UNIT_RE, "л.с.");
  }
  if (lang === "de") t = t.replace(HORSEPOWER_UNIT_RE, "PS");
  if (lang === "en") t = t.replace(HORSEPOWER_UNIT_RE, "hp");
  return t;
}

/** Laukiem, kuros pustulkojums („Continuously Variable ātrumkārba”) izskatās kā kļūda. */
const PARTIAL_TRANSLATION_GUARD_FIELDS = new Set<string>(["transmission", "drive", "body", "vehicleType", "fuel"]);

/**
 * true, ja tulkotajā tekstā palikuši oriģinālie angļu vārdi (≥3 burti, ne saīsinājumi kā CVT/DSG),
 * t.i. sanācis pustulkojums.
 */
function isHalfTranslated(original: string, out: string): boolean {
  if (out === original) return false;
  const origWords = new Set((original.match(/(?<!\p{L})[A-Za-z]{3,}(?!\p{L})/gu) ?? []).map((w) => w.toLowerCase()));
  const outWords = out.match(/(?<!\p{L})[A-Za-z]{3,}(?!\p{L})/gu) ?? [];
  return outWords.some((w) => w !== w.toUpperCase() && origWords.has(w.toLowerCase()) && !KEEP_BRAND_WORDS.has(w.toLowerCase()));
}

const TRANSMISSION_CORE: Record<"manual" | "automatic" | "dual", LangMap> = {
  manual: { lv: "manuālā ātrumkārba", en: "manual transmission", ru: "механическая коробка передач", de: "Schaltgetriebe" },
  automatic: { lv: "automātiskā ātrumkārba", en: "automatic transmission", ru: "автоматическая коробка передач", de: "Automatikgetriebe" },
  dual: { lv: "divsajūgu ātrumkārba", en: "dual-clutch transmission", ru: "коробка передач с двумя сцеплениями", de: "Doppelkupplungsgetriebe" },
};

/**
 * 23.12 (carVertical «7-speed automatic... (G1D)»): apraksts aprauts vai ar asti, kuras nav vārdnīcā. Puslatviska teksta
 * vietā tikai drošie fakti: pakāpes, veids, pilnpiedziņa un kods iekavās. null - pakāpes un veids nav skaidri.
 */
function transmissionCoreLabel(raw: string, lang: ClientReportLang): string | null {
  const speeds = /^(\d{1,2})[- ]?speed\b/i.exec(raw)?.[1];
  const kind = /\bdual[- ]clutch\b/i.test(raw) ? "dual" : /\bmanual\b/i.test(raw) ? "manual" : /\bautomatic\b/i.test(raw) ? "automatic" : null;
  if (!speeds || !kind) return null;
  const code = /\(([A-Z0-9]{2,8})\)\s*$/.exec(raw)?.[1];
  const awd = /\b(?:four|all|4)[- ]wheel drive\b|\b(?:awd|4wd)\b/i.test(raw);
  const n = { lv: `${speeds} pakāpju`, en: `${speeds}-speed`, ru: `${speeds}-ступенчатая`, de: `${speeds}-Gang` }[lang];
  const drive = { lv: "pilnpiedziņa", en: "all-wheel drive", ru: "полный привод", de: "Allradantrieb" }[lang];
  return `${n} ${TRANSMISSION_CORE[kind][lang]}${awd ? `, ${drive}` : ""}${code ? ` (${code})` : ""}`;
}

function exactHit(raw: string, lang: ClientReportLang): string | null {
  const key = normKey(raw);
  let best: (typeof EXACT)[number] | null = null;
  for (const row of EXACT) {
    if (row.keys.some((k) => normKey(k) === key)) {
      if (!best || row.keys[0]!.length > best.keys[0]!.length) best = row;
    }
  }
  return best ? best.out[lang] : null;
}

function applyTokens(raw: string, lang: ClientReportLang, field?: string): string {
  let t = applySpecTokens(raw, lang, field);
  for (const row of TOKEN) t = t.replace(row.re, row.out[lang]);
  return collapse(field && SPEC_GROUP_OF_FIELD[field] === "body" ? dedupeSlashParts(t) : t);
}

/**
 * „Automātiskā (7 pakāpju automātiskā ātrumkārba)” -> „Automātiskā (7 pakāpju)”: iekavās neatkārto
 * ārējo vārdu un „ātrumkārba” (Nils 22.11). Ja pēc tīrīšanas nekas nepaliek - iekavas saturs nemainās.
 */
function dedupeInnerAgainstOuter(outer: string, inner: string, lang: ClientReportLang): string {
  const o = collapse(outer).toLocaleLowerCase();
  if (!o || !collapse(inner).toLocaleLowerCase().includes(o)) return inner;
  const gearbox = { lv: "ātrumkārba", en: "transmission", ru: "коробка передач", de: "Getriebe" }[lang];
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cleaned = collapse(
    inner.replace(new RegExp(esc(collapse(outer)), "iu"), "").replace(new RegExp(esc(gearbox), "iu"), ""),
  );
  return cleaned || inner;
}

/**
 * Krāsa / salons: „PALLADIUMSILBER - METALLICLACK” -> „Palladiumsilber - metāliskā”. Ražotāja krāsas
 * nosaukums paliek oriģinālā (to neatskārš), bet vairs nekliedz lielajiem burtiem; apdares vārdi tulkoti.
 * Kodi iekavās („(LUSW)”, „(701A)”) netiek skarti.
 */
function translateColorLikeValue(raw: string, lang: ClientReportLang): string {
  const parts = raw.split(/(\([^)]*\))/g);
  return collapse(
    parts
      .map((part) => {
        if (part.startsWith("(")) return part;
        const tokened = applyColorTokens(applyTokens(part, lang), lang);
        return tokened.replace(
          /(?<!\p{L})(\p{Lu})(\p{Lu}{3,})(?!\p{L})/gu,
          (_m, first: string, rest: string) => first + rest.toLocaleLowerCase(),
        );
      })
      .join(" "),
  ).replace(/\s+\)/g, ")").replace(/\(\s+/g, "(");
}

/* ---------- Degviela (03.12, Lexus JTHADAAD905005103): «PETROL/ELECTRIC» -> «Benzīns/elektro» ---------- */

const FUEL_PART: Array<{ re: RegExp; out: LangMap }> = [
  { re: /^(?:petrol|gasoline|gas\.?oline|benzin[e]?|benzīns|essence|super|unleaded|бензин)$/i, out: { lv: "benzīns", en: "petrol", ru: "бензин", de: "Benzin" } },
  { re: /^(?:diesel|dīzelis|dīzeļdegviela|dizel|дизель)$/i, out: { lv: "dīzelis", en: "diesel", ru: "дизель", de: "Diesel" } },
  { re: /^(?:electric|electricity|elektro|elektrisks|elektriskais|elektrība|ev|bev|électrique|электро|электричество)$/i, out: { lv: "elektro", en: "electric", ru: "электро", de: "Elektro" } },
  { re: /^(?:hybrid|hibrīds|hybride|гибрид)$/i, out: { lv: "hibrīds", en: "hybrid", ru: "гибрид", de: "Hybrid" } },
  { re: /^(?:mild[- ]hybrid|mhev|viegls hibrīds)$/i, out: { lv: "viegls hibrīds (MHEV)", en: "mild hybrid (MHEV)", ru: "мягкий гибрид (MHEV)", de: "Mild-Hybrid (MHEV)" } },
  { re: /^(?:phev|plug-?in(?: hybrid)?(?: electric)?|pieslēdzamais hibrīds)$/i, out: { lv: "PHEV", en: "PHEV", ru: "PHEV", de: "PHEV" } },
  { re: /^lpg$/i, out: { lv: "LPG", en: "LPG", ru: "LPG", de: "LPG" } },
  { re: /^cng$/i, out: { lv: "CNG", en: "CNG", ru: "CNG", de: "CNG" } },
  { re: /^(?:gas|gāze|naftas gāze)$/i, out: { lv: "gāze", en: "gas", ru: "газ", de: "Gas" } },
  { re: /^(?:hydrogen|ūdeņradis|wasserstoff|водород)$/i, out: { lv: "ūdeņradis", en: "hydrogen", ru: "водород", de: "Wasserstoff" } },
  { re: /^(?:no fuel|none|nav)$/i, out: { lv: "bez degvielas", en: "no fuel", ru: "без топлива", de: "kein Kraftstoff" } },
];

/** Veselas frāzes, kas satur vairākus vārdus („Elhybrid diesel”), pirms dalīšanas pa daļām. */
const FUEL_PHRASE: Array<{ re: RegExp; out: LangMap }> = [
  // 18.12 (Urus): CSDD «Elektrība un benzīns» dīlera tabulā bija «Electric/petrol», CSDD tabulā un vākā «Electricity and petrol» - viens nosaukums visur.
  { re: /^(?:elektrība|elektroenerģija|electricity|electric)\s+(?:un|and)\s+(?:benzīns|petrol)$/i, out: { lv: "elektrība un benzīns", en: "electricity and petrol", ru: "электричество и бензин", de: "Strom und Benzin" } },
  { re: /^(?:elektrība|elektroenerģija|electricity|electric)\s+(?:un|and)\s+(?:dīzelis|dīzeļdegviela|diesel)$/i, out: { lv: "elektrība un dīzelis", en: "electricity and diesel", ru: "электричество и дизель", de: "Strom und Diesel" } },
  { re: /^(?:el)?hybrid[- ]diesel$|^diesel[- ]hybrid$|^(?:diesel|dīzelis)\/(?:hybrid|hibrīds)$/i, out: { lv: "dīzeļa hibrīds", en: "diesel hybrid", ru: "дизельный гибрид", de: "Diesel-Hybrid" } },
  { re: /^(?:el)?hybrid[- ](?:petrol|benzin)$|^(?:petrol|benzin)[- ]hybrid$/i, out: { lv: "benzīna hibrīds", en: "petrol hybrid", ru: "бензиновый гибрид", de: "Benzin-Hybrid" } },
  { re: /^(?:petrol|benzin|benzīns)\/(?:plug-?in hybrid(?: electric)?|phev)$/i, out: { lv: "benzīns/PHEV", en: "petrol/PHEV", ru: "бензин/PHEV", de: "Benzin/PHEV" } },
  { re: /^(?:diesel|dīzelis)\/(?:plug-?in hybrid(?: electric)?|phev)$/i, out: { lv: "dīzelis/PHEV", en: "diesel/PHEV", ru: "дизель/PHEV", de: "Diesel/PHEV" } },
];

/**
 * Degvielas vērtība atskaites valodā; kombinācijas ar «/», «,», «+», «and»: «PETROL/ELECTRIC» -> «benzīns/elektro» (pirmo burtu liek izsaucējs, kā pārējiem laukiem).
 * Neatpazīta daļa -> null (izsaucējs atstāj kā ir).
 */
export function translateFuelValue(raw: string, lang: ClientReportLang): string | null {
  const whole = collapse(raw);
  const phrase = FUEL_PHRASE.find((r) => r.re.test(whole));
  if (phrase) return phrase.out[lang];
  const parts = whole
    .split(/\s*(?:\/|,|\+|&|\band\b|\bund\b|\bun\b)\s*/i)
    .filter(Boolean);
  if (parts.length === 0) return null;
  const out: string[] = [];
  for (const part of parts) {
    const hit = FUEL_PART.find((r) => r.re.test(part.trim()));
    if (!hit) return null;
    const v = hit.out[lang];
    if (!out.includes(v)) out.push(v);
  }
  return out.join("/");
}

/** Vispārīga dīlera vērtība atskaites valodā. Kodiem / VIN / datumiem nemaina. */
export function translateDealerVehicleValue(
  field: keyof OutvinVehicleInfo | string,
  raw: string,
  lang: ClientReportLang,
): string {
  let t = collapse(raw);
  // „LEFT (Europe)”, „left (L)” - burts / reģions iekavās klientam nav vajadzīgs.
  if (field === "steeringSide") t = collapse(t.replace(/\s*\((?:L|R|Europe|EU)\)\s*$/i, ""));
  if (!t) return t;
  if (field === "model" || field === "modelSeries") return t;
  if (field === "fuel") {
    const f = translateFuelValue(t, lang);
    if (f) return f;
  }
  if (field === "countryRegion") return normalizeCountryName(t, lang) || t;
  if (field === "power") return localizePower(t, lang);
  if (field === "displacement") {
    const cc = formatBareEngineDisplacement(t, lang);
    if (cc) return cc;
    // 18.12 (Urus EN PDF): «4,0 l» EN atskaitē palika ar komatu - decimālzīme pēc valodas (EN punkts, citur komats).
    if (/^\d+(?:[.,]\d+)?\s*l$/i.test(t)) {
      const liters = displacementLiters(t, lang);
      if (liters) return `${liters} ${lang === "ru" ? "л" : "l"}`;
    }
  }
  if (KEEP_FIELDS.has(field as keyof OutvinVehicleInfo) && looksLikeCode(t.split(/\s+/)[0] ?? t)) {
    return t;
  }
  if (field === "vinCode" || field === "engineCode" || field === "engineNumber") return t;
  if (field === "colorCode" || field === "interiorCode" || field === "modelCode") return t;
  if (field === "productionDate" || field === "firstRegistration" || field === "warrantyStartDate") return t;
  // 03.12: ES kategorijas (M1/N1), 4MATIC, 2WD u.c. izskatās pēc koda, bet ir vārdnīcā.
  if (SPEC_FIELDS.has(String(field))) {
    const specExact = exactHit(t, lang);
    if (specExact) return specExact;
  }
  if (looksLikeCode(t) && t === t.toUpperCase() && t.length <= 12) return t;
  // „3' G21 Touring”, „F11 (MUE)” - virsbūves lauks satur šasijas kodu = modeļa teksts, nevis virsbūves veids.
  if (SPEC_GROUP_OF_FIELD[String(field)] === "body" && /(?<![\p{L}\d])[A-Z]\d{2,3}(?![\p{L}\d])/u.test(t.replace(/\([^)]*\)/g, ""))) return t;

  const exact = exactHit(t, lang);
  if (exact) return exact;
  if (field === "color" || field === "interior") return translateColorLikeValue(t, lang);

  if (field === "transmission") t = collapse(t.replace(/\s*(?:\.{2,}|…)\s*/g, " "));
  /** Pustulkota ātrumkārba: drošais kodols klienta valodā; citādi oriģināls. */
  const partialFallback = (): string => (field === "transmission" ? transmissionCoreLabel(t, lang) : null) ?? t;
  const guardPartial = lang !== "en" && PARTIAL_TRANSLATION_GUARD_FIELDS.has(String(field));

  // 13.12 (VW OE VIN Lookup): «5-speed manual transmission (G0C) · LEG» - tas, kas aiz iekavām, nav iekavu saturs
  // («(G0C) · LEG)»). Daļas aiz «·» tulko atsevišķi.
  const afterParen = /^([^·]*\([^()]*\))((?:\s*·\s*[^·()]+)+)$/.exec(t);
  if (afterParen) {
    const rest = afterParen[2]!.split("·").map((x) => x.trim()).filter(Boolean);
    return [afterParen[1]!, ...rest].map((x) => translateDealerVehicleValue(field, x, lang)).join(" · ");
  }

  if (t.includes("(") && t.includes(")")) {
    const inner = t.replace(/^[^(]+\(/, "").replace(/\)\s*$/, "");
    const outer = t.slice(0, t.indexOf("(")).trim();
    const outerT = exactHit(outer, lang) ?? applyTokens(outer, lang, String(field));
    const innerT = exactHit(inner, lang) ?? applyTokens(inner, lang, String(field));
    if (outerT && innerT) {
      // B22: „LHD (left-hand drive)” -> „Kreisā stūre”, nevis „Kreisā stūre (Kreisā stūre)”.
      const dedupedInner = dedupeInnerAgainstOuter(outerT, innerT, lang);
      if (normKey(dedupedInner) === normKey(outerT)) return outerT;
      const out = `${outerT} (${dedupedInner})`;
      // Pustulkojuma vietā labāk oriģināls nekā „Continuously Variable ātrumkārba”.
      return guardPartial && isHalfTranslated(t, out) ? partialFallback() : out;
    }
  }

  const tokened = applyTokens(t, lang, String(field));
  if (guardPartial && tokened && isHalfTranslated(t, tokened)) return partialFallback();
  return tokened || t;
}

export const DEALER_VEHICLE_VALUE_TRANSLATABLE_KEYS: (keyof OutvinVehicleInfo)[] = [
  "vehicleType",
  "transmission",
  "steeringSide",
  "body",
  "drive",
  "power",
  "countryRegion",
  "color",
  "interior",
  "fuel",
];

/* ---------- Business audits 23.11 (B23-B27, A9): tīrāki dīlera lauki PDF tabulā ---------- */

const TRANSMISSION_TYPE: Record<"manual" | "automatic", LangMap> = {
  manual: { lv: "Manuāla", en: "Manual", ru: "Механическая", de: "Schaltgetriebe" },
  automatic: { lv: "Automātiskā", en: "Automatic", ru: "Автоматическая", de: "Automatik" },
};
const SPEEDS: LangMap = { lv: "{n} pakāpju", en: "{n}-speed", ru: "{n}-ступенчатая", de: "{n}-Gang" };

/**
 * B23: Stellantis „ML6CV (STT TYPE 6-SPEED MANUAL GEARBOX )” -> „Manuāla, 6 pakāpju (ML6CV)”.
 * Tikai, ja formāts ir „KODS (apraksts ar SPEED + MANUAL/AUTOMATIC)”; citādi null.
 */
export function formatDealerTransmissionCode(raw: string, lang: ClientReportLang): string | null {
  const m = /^([A-Z0-9]{3,10})\s*\((.+)\)\s*$/.exec(collapse(raw));
  if (!m) return null;
  const code = m[1]!;
  const desc = m[2]!;
  const type = /\bmanual\b/i.test(desc) ? "manual" : /\bauto(?:matic)?\b/i.test(desc) ? "automatic" : null;
  const speeds = /\b(\d{1,2})[- ]?speed\b/i.exec(desc)?.[1];
  if (!type && !speeds) return null;
  const parts = [type ? TRANSMISSION_TYPE[type][lang] : "", speeds ? SPEEDS[lang].replace("{n}", speeds) : ""].filter(Boolean);
  return `${parts.join(", ")} (${code})`;
}

const FUEL_WORD: Record<string, LangMap> = {
  diesel: { lv: "dīzelis", en: "diesel", ru: "дизель", de: "Diesel" },
  essence: { lv: "benzīns", en: "petrol", ru: "бензин", de: "Benzin" },
  petrol: { lv: "benzīns", en: "petrol", ru: "бензин", de: "Benzin" },
  gasoline: { lv: "benzīns", en: "petrol", ru: "бензин", de: "Benzin" },
};

function displacementLiters(raw: string, lang: ClientReportLang): string {
  const t = collapse(raw).toLowerCase();
  let liters: number | null = null;
  const l = /^(\d+(?:[.,]\d+)?)\s*l$/.exec(t);
  if (l) liters = Number(l[1]!.replace(",", "."));
  const cc = /^(\d{3,4})\s*(?:cc|cm3|cm³|ccm)$/.exec(t);
  if (cc) liters = Math.round(Number(cc[1]) / 100) / 10;
  if (liters == null || !Number.isFinite(liters) || liters <= 0) return "";
  const s = liters.toFixed(1);
  return lang === "en" ? s : s.replace(".", ",");
}

/**
 * 09.12 (Porsche Cayenne): dīlera «Dzinējs» = «2995» bez mērvienības -> «3,0 l (2995 cm³)» (RU «3,0 л (2995 см³)»).
 * Tikai tilpums cm³ (600-9000, ar vai bez «cc / ccm / cm3»); `strict` (dzinēja koda laukā) - tikai 4 cipari,
 * lai trīsciparu dzinēju kodi («642») netiktu pārvērsti. null - nav tīrs tilpums.
 */
export function formatBareEngineDisplacement(raw: string, lang: ClientReportLang, strict = false): string | null {
  const t = collapse(raw).toLowerCase();
  const m = strict ? /^(\d{4})$/.exec(t) : /^(\d{3,4})\s*(?:cc|ccm|cm3|cm³|куб\.?\s*см|см3|см³)?$/.exec(t);
  if (!m) return null;
  const cc = Number(m[1]);
  if (!Number.isFinite(cc) || cc < 600 || cc > 9000) return null;
  const liters = (Math.round(cc / 100) / 10).toFixed(1);
  const l = lang === "en" ? liters : liters.replace(".", ",");
  return lang === "ru" ? `${l} л (${cc} см³)` : `${l} l (${cc} cm³)`;
}

/**
 * B24: „(10 DY3M 4074562) DIESEL DW10FE FAP 90KW” -> „2,0 dīzelis DW10FE, 90 kW”.
 * Iekavās ir dzinēja sērijas numurs - klientam to nerāda. Ja formāts neatpazīts - tikai bez sērijas numura.
 */
export function formatDealerEngineCode(raw: string, displacement: string, lang: ClientReportLang): string {
  const t = collapse(raw).replace(/\s*[,;]+\s*$/, "");
  // 09.12: koda vietā tikai tilpums («2995») - ar mērvienību.
  const bareCc = formatBareEngineDisplacement(t, lang, true);
  if (bareCc) return bareCc;
  // 08.12: «CZPA 4-cylinder SI engine 2.0 l/132 kW (16V) turbo FSI,» -> «2,0 benzīns CZPA, 4 cilindri, 132 kW, turbo FSI».
  const vw = /^([A-Z][A-Z0-9]{2,5})\s+(\d{1,2})-cylinder\s+(SI|CI|petrol|diesel)?\s*engine\s+(\d(?:[.,]\d)?)\s*l\s*\/\s*(\d{2,3})\s*kW(?:\s*\(\d{1,2}V\))?\s*(.*)$/i.exec(t);
  if (vw) {
    const kind = (vw[3] ?? "").toLowerCase();
    const fuel = kind === "si" || kind === "petrol" ? FUEL_WORD.petrol! : kind === "ci" || kind === "diesel" ? FUEL_WORD.diesel! : null;
    const liters = vw[4]!.replace(",", ".");
    const cylN = Number(vw[2]);
    const ruCyl = cylN % 10 === 1 && cylN !== 11 ? "цилиндр" : cylN % 10 >= 2 && cylN % 10 <= 4 && (cylN < 12 || cylN > 14) ? "цилиндра" : "цилиндров";
    const cyl = { lv: "cilindri", en: "cylinders", ru: ruCyl, de: "Zylinder" }[lang];
    const tail = vw[6]!.replace(/\s*[,;]+\s*$/, "").trim();
    return [
      [lang === "en" ? liters : liters.replace(".", ","), fuel ? fuel[lang] : "", vw[1]!.toUpperCase()].filter(Boolean).join(" "),
      `${vw[2]} ${cyl}`,
      `${vw[5]} kW`,
      tail,
    ]
      .filter(Boolean)
      .join(", ");
  }
  const serial = /^\(([^)]*\d{5,}[^)]*)\)\s*(.*)$/.exec(t);
  if (!serial) return t;
  const rest = serial[2]!.trim();
  if (!rest) return "";
  const tokens = rest.split(/\s+/);
  const fuelTok = tokens.find((w) => FUEL_WORD[w.toLowerCase()]);
  const powerTok = tokens.find((w) => /^\d{2,3}kw$/i.test(w));
  const codeTok = tokens.find((w) => /^[A-Z]{1,4}\d{1,3}[A-Z0-9]{0,4}$/.test(w) && w !== powerTok);
  if (!fuelTok || !codeTok) return rest;
  const head = [displacementLiters(displacement, lang), FUEL_WORD[fuelTok.toLowerCase()]![lang], codeTok].filter(Boolean).join(" ");
  return powerTok ? `${head}, ${powerTok.replace(/kw$/i, " kW")}` : head;
}

/** B25: „Banquise white paint” - vārds „paint” krāsas laukā ir lieks. */
export function stripPaintWord(raw: string): string {
  return collapse(raw.replace(/\s+(?:paint|lack|peinture)\s*$/i, ""));
}

/** B26: „(FX)” - salons ir tikai kods bez apraksta. */
export function isBareTrimCode(raw: string): boolean {
  return /^\(?\s*[A-Z0-9]{1,6}\s*\)?$/.test(collapse(raw));
}

/* ---------- Vispārīga ieeja visiem avotiem (TheCarApi, CheckThisReg, auto-records, CSDD u.c.) ---------- */

export type VehicleSpecKind = "transmission" | "drive" | "body" | "vehicleType" | "steering" | "fuel" | "color" | "interior";

const SPEC_KIND_FIELD: Record<VehicleSpecKind, string> = {
  transmission: "transmission",
  drive: "drive",
  body: "body",
  vehicleType: "vehicleType",
  steering: "steeringSide",
  fuel: "fuel",
  color: "color",
  interior: "interior",
};

const SIMPLE_COLOR: { re: RegExp; out: LangMap }[] = [
  { re: /^black$/i, out: { lv: "melns", en: "black", ru: "чёрный", de: "schwarz" } },
  { re: /^white$/i, out: { lv: "balts", en: "white", ru: "белый", de: "weiß" } },
  { re: /^silver$/i, out: { lv: "sudrabs", en: "silver", ru: "серебристый", de: "silber" } },
  { re: /^gr[ae]y$/i, out: { lv: "pelēks", en: "grey", ru: "серый", de: "grau" } },
  { re: /^blue$/i, out: { lv: "zils", en: "blue", ru: "синий", de: "blau" } },
  { re: /^red$/i, out: { lv: "sarkans", en: "red", ru: "красный", de: "rot" } },
  { re: /^green$/i, out: { lv: "zaļš", en: "green", ru: "зелёный", de: "grün" } },
  { re: /^brown$/i, out: { lv: "brūns", en: "brown", ru: "коричневый", de: "braun" } },
  { re: /^beige$/i, out: { lv: "bežs", en: "beige", ru: "бежевый", de: "beige" } },
  { re: /^orange$/i, out: { lv: "oranžs", en: "orange", ru: "оранжевый", de: "orange" } },
  { re: /^yellow$/i, out: { lv: "dzeltens", en: "yellow", ru: "жёлтый", de: "gelb" } },
  { re: /^gold$/i, out: { lv: "zelta", en: "gold", ru: "золотистый", de: "gold" } },
];
const SHADE: Record<"dark" | "light", LangMap> = {
  dark: { lv: "tumši", en: "dark", ru: "тёмно-", de: "dunkel" },
  light: { lv: "gaiši", en: "light", ru: "светло-", de: "hell" },
};
const SIMPLE_COLOR_RE = /^(?:(dark|light)\s+)?(black|white|silver|gr[ae]y|blue|red|green|brown|beige|orange|yellow|gold)$/i;

/**
 * Transporta informācijas / tehnisko datu lauka vērtība klientam (PDF / e-pasts), deterministiski, bez AI.
 * Neatpazīta vērtība paliek oriģinālā. Admins rāda oriģinālu - šo nelieto admina skatos.
 * Pirmo burtu pārvērš par lielo (tabulu stils).
 */
export function translateVehicleSpecValue(kind: VehicleSpecKind, raw: string, lang: ClientReportLang): string {
  const t = collapse(raw);
  if (!t) return t;
  const field = SPEC_KIND_FIELD[kind];
  // Krāsa citiem avotiem: tikai vienkāršie pamatnosaukumi; zīmolu nosaukumi („Caviar Metallic”) paliek oriģinālā.
  if (kind === "color") {
    // TheCarApi: „carcolor.silver” - atslēgas prefikss.
    const simple = SIMPLE_COLOR_RE.exec(t.replace(/^carcolor\./i, ""));
    if (!simple) return t;
    const shade = simple[1] ? SHADE[simple[1]!.toLowerCase() as "dark" | "light"][lang] + (lang === "ru" || lang === "de" ? "" : " ") : "";
    const base = SIMPLE_COLOR.find((c) => c.re.test(simple[2]!))!.out[lang];
    const v = shade + base;
    return v.charAt(0).toLocaleUpperCase(lang === "lv" ? "lv" : lang) + v.slice(1);
  }
  const out = translateDealerVehicleValue(field, translateDealerVehicleCodeLv(field, t), lang);
  return out ? out.charAt(0).toLocaleUpperCase(lang === "lv" ? "lv" : lang) + out.slice(1) : t;
}
