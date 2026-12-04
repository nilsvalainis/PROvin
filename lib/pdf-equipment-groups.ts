/**
 * Klienta PDF: dīlera aprīkojums (Nila «jā» 03.12, variants A) - augšā svarīgākās opcijas (2 kolonnās ar ikonu),
 * pārējās pa grupām divkolonnu sarakstā (nosaukums labi lasāms, kods sīki pelēks labajā malā, plānas atdalītājlīnijas),
 * tad «Nav aprīkots ar» un «Citi kodi» («+N tehniski ražošanas kodi»). Nekāda krāsaina teksta, nekādu kreiso joslu.
 *
 * Klasifikācija: 1) zināmo kodu tabula pa zīmoliem (BMW S-kodi, Mercedes kodi, VW grupas PR kodi);
 * 2) atslēgvārdi aprakstā (EN/DE/LV/RU) - der jebkuram zīmolam. Apraksts paliek oriģinālā (netulko).
 *
 * SVARĪGĀKĀS (IZCELTĀS) OPCIJAS - princips (docs/aprikojums-izceltas-opcijas.md):
 * 1) katrai rindai nosaka «svarīgo opciju» (`EquipmentFeatureId`) pēc koda tabulas vai apraksta atslēgvārdiem;
 * 2) katrai opcijai ir kategorija un svars (`EQUIPMENT_FEATURE_PRIORITY`): pakas (M Sport / S line / AMG / R-Line),
 *    drošība un asistenti (ACC, joslu / aklās zonas asistents, 360° kamera), komforts (panorāma, ādas salons,
 *    sēdekļu ventilācija / apsilde, Climatronic 2+ zonas, keyless), multimēdija (navigācija, premium audio, HUD),
 *    tehnika (LED / Matrix, pneimopiekare, pilnpiedziņa, automāts, sakabe);
 * 3) izvēlas pēc svara dilstoši, katru opciju vienreiz, ne vairāk par `EQUIPMENT_HIGHLIGHTS_MAX` (6);
 *    vienkāršāko nerāda, ja ir vērtīgākā (ACC > parastā kruīza kontrole, 360° > atpakaļskata kamera);
 * 4) negatīvie («Without… / Bez…») un tehniskie / ražošanas kodi nekad netiek izcelti automātiski;
 *    piederumi («Gearshift knob», «Steering wheel leather», «Navigation preparation») nav opcija;
 * 5) admina manuālā izvēle (zvaigzne «Komplektācija» tabulā) pārraksta automātisko: «on» - vienmēr augšā
 *    (pirmās, līdz `EQUIPMENT_HIGHLIGHTS_MANUAL_MAX`), «off» - nekad; atlikušās vietas līdz 6 aizpilda automātiski.
 *
 * OEM build sheet «Kategorija. Vērtība» (Toyota / Lexus, 03.12): `lib/oem-build-sheet-equipment.ts` dod tīru
 * nosaukumu (`label`, tikai PDF), negatīvos «X. Without / W/o / None» un tehniskās rindas. Adminā - oriģināls.
 */

import type { ClientReportLang } from "@/lib/client-report-i18n";
import { splitEquipmentText } from "@/lib/report-language-fixes";
import { textIndicatesSunroof } from "@/lib/sunroof-equipment";
import { cleanBuildSheetEquipment } from "@/lib/oem-build-sheet-equipment";
import { groupOfEquipmentText } from "@/lib/equipment-group-rules";

export type EquipmentGroupId = "safety" | "comfort" | "media" | "drive" | "other";

export type EquipmentFeatureId =
  | "sport"
  | "roof"
  | "lights"
  | "cruise"
  | "assist"
  | "hud"
  | "audio"
  | "camera360"
  | "suspension"
  | "awd"
  | "tow"
  | "seatsPremium"
  | "powerDoors"
  | "navigation"
  | "leather"
  | "climate"
  | "camera"
  | "parking"
  | "gearbox"
  | "keyless"
  | "seatHeat"
  | "alloys"
  | "cruiseBasic";

/** Admina manuālā izcelšana: «on» - vienmēr svarīgajā, «off» - nekad; nav - automātiski. */
export type EquipmentHighlightOverride = "on" | "off";

export type EquipmentItem = { code: string; description: string; highlight?: EquipmentHighlightOverride };

export type ClassifiedEquipment = EquipmentItem & {
  group: EquipmentGroupId;
  /** Tīrs nosaukums klientam (OEM build sheet); nav - rāda `description`. */
  label?: string;
  /** Svarīgākā opcija (augšējās joslas), ja ir. */
  feature: EquipmentFeatureId | null;
  /** «Without… / Bez… / Nav…» - nav aprīkojums (03.12: nekad svarīgajā, nekad grupās). */
  negative?: boolean;
  /** Tehnisks / ražošanas kods (akumulators, plāksnītes, iekšējās atšķirības…) - tikai «Citi kodi». */
  tech?: boolean;
};

/** Svarīgas opcijas, kuru NAV - klientam viena pelēka rinda «Nav aprīkots ar: …». */
export type MissingEquipmentId = "tow" | "navigation" | "parking" | "aircon" | "cruise" | "camera" | "seatHeat";

export type EquipmentLayout = {
  highlights: ClassifiedEquipment[];
  groups: { id: Exclude<EquipmentGroupId, "other">; items: ClassifiedEquipment[] }[];
  /** Nezināmie un tehniskie kodi (nezināmie pirmie). */
  other: ClassifiedEquipment[];
  /** Svarīgās opcijas, kuru nav (no negatīvajiem kodiem; ja tāda pati opcija ir pozitīva - nerāda). */
  missing: MissingEquipmentId[];
  /** Visas rindas (arī negatīvās un tehniskās) - adminam / sliekšņiem. */
  total: number;
  /** Reālais aprīkojums klientam (svarīgākais + grupas, bez dublikātiem). */
  equipmentCount: number;
  negativeCount: number;
};

export type EquipmentBrand = "bmw" | "mercedes" | "vw" | "toyota" | "other";

type Tx = Record<ClientReportLang, string>;

export const EQUIPMENT_TX = {
  title: { lv: "Aprīkojums", en: "Equipment", ru: "Комплектация", de: "Ausstattung" },
  highlights: { lv: "Svarīgākais aprīkojums", en: "Key equipment", ru: "Главное в комплектации", de: "Wichtigste Ausstattung" },
  safety: {
    lv: "Drošība un palīgsistēmas",
    en: "Safety & driver assistance",
    ru: "Безопасность и системы помощи",
    de: "Sicherheit & Assistenzsysteme",
  },
  comfort: { lv: "Komforts un salons", en: "Comfort and interior", ru: "Комфорт и салон", de: "Komfort und Innenraum" },
  media: {
    lv: "Multivide un navigācija",
    en: "Multimedia & navigation",
    ru: "Мультимедиа и навигация",
    de: "Multimedia & Navigation",
  },
  drive: {
    lv: "Dzinējs, šasija un virsbūve",
    en: "Drivetrain, chassis and body",
    ru: "Двигатель, шасси и кузов",
    de: "Antrieb, Fahrwerk und Karosserie",
  },
  other: { lv: "Citi kodi", en: "Other codes", ru: "Прочие коды", de: "Weitere Codes" },
  options: { lv: "opcijas", en: "options", ru: "опций", de: "Optionen" },
  missing: { lv: "Nav aprīkots ar", en: "Not equipped with", ru: "Не оснащено", de: "Nicht ausgestattet mit" },
  moreCodes: { lv: "citi kodi", en: "more codes", ru: "других кодов", de: "weitere Codes" },
  techCodes: {
    lv: "tehniski ražošanas kodi",
    en: "technical production codes",
    ru: "технических заводских кодов",
    de: "technische Produktionscodes",
  },
} satisfies Record<string, Tx>;

export const MISSING_EQUIPMENT_TX: Record<MissingEquipmentId, Tx> = {
  tow: { lv: "sakabe", en: "tow hitch", ru: "фаркоп", de: "Anhängerkupplung" },
  navigation: { lv: "navigācija", en: "navigation", ru: "навигация", de: "Navigation" },
  parking: { lv: "parkošanās sensori", en: "parking sensors", ru: "парктроник", de: "Einparkhilfe" },
  aircon: { lv: "kondicionieris", en: "air conditioning", ru: "кондиционер", de: "Klimaanlage" },
  cruise: { lv: "kruīza kontrole", en: "cruise control", ru: "круиз-контроль", de: "Tempomat" },
  camera: { lv: "atpakaļskata kamera", en: "rear view camera", ru: "камера заднего вида", de: "Rückfahrkamera" },
  seatHeat: { lv: "sēdekļu apsilde", en: "heated seats", ru: "подогрев сидений", de: "Sitzheizung" },
};

export function equipmentT(key: keyof typeof EQUIPMENT_TX, lang: ClientReportLang): string {
  return EQUIPMENT_TX[key][lang] || EQUIPMENT_TX[key].lv;
}

export function equipmentBrandOf(makeModel: string): EquipmentBrand {
  const t = (makeModel ?? "").toUpperCase().replace(/Š/g, "S");
  if (/\b(BMW|MINI)\b/.test(t)) return "bmw";
  if (/MERCEDES|\bBENZ\b|\bMB\b|SMART/.test(t)) return "mercedes";
  if (/\b(VW|VOLKSWAGEN|AUDI|SKODA|SEAT|CUPRA|PORSCHE)\b/.test(t)) return "vw";
  if (/\b(TOYOTA|LEXUS)\b/.test(t)) return "toyota";
  // 04.12: modeļa nosaukums bez zīmola («Tiguan», «GLK 220 CDI», «530», «F30») - kodu tabulas tāpat der.
  if (/\b(PASSAT|TIGUAN|TOUAREG|TOURAN|CADDY|AMAROK|GOLF|POLO|ARTEON|T-?ROC|T-?CROSS|SHARAN|MULTIVAN|TRANSPORTER|CRAFTER|ID\.?[3-9]|OCTAVIA|SUPERB|KODIAQ|KAROQ|KAMIQ|FABIA|SCALA|RAPID|ENYAQ|IBIZA|LEON|ATECA|ARONA|TARRACO|FORMENTOR|CAYENNE|MACAN|PANAMERA|TAYCAN|E-?TRON|Q[2-8]|A[1-8]|S[3-8]|RS ?[3-7])\b/.test(t)) return "vw";
  if (/\b(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLS|SLK|SLC|SPRINTER|VITO|VIANO|CITAN|[A-Z]-?(?:KLASSE|CLASS)|[CEGS]\d{3}|AMG|EQ[ABCESV])\b/.test(t)) return "mercedes";
  if (/\b(?:[1-8]\d{2}[A-Z]{0,2}|[XZ][1-7]|I[3-8]|IX\d?|[EFGUI]\d{2})\b/.test(t) && !/\b(?:HONDA|FORD|VOLVO|OPEL|NISSAN|PEUGEOT|RENAULT|CITROEN|FIAT|MAZDA|KIA|HYUNDAI|SUBARU|SUZUKI|MITSUBISHI|LAND|JAGUAR|ALFA|DACIA|JEEP|TESLA)\b/.test(t)) return "bmw";
  return "other";
}

/** BMW «S0337A» / «S337A» / «337» -> «337». */
export function normalizeEquipmentCode(code: string, brand: EquipmentBrand): string {
  const c = (code ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (brand === "bmw") {
    const m = c.match(/^S?0([0-9A-Z]{3})A?$/) ?? c.match(/^S([0-9A-Z]{3})A?$/);
    if (m) return m[1]!;
  }
  return c;
}

type CodeInfo = { g: EquipmentGroupId; f?: EquipmentFeatureId };

/** Zināmie kodi (tikai droši zināmie; pārējos klasificē pēc apraksta). */
const CODE_TABLE: Record<Exclude<EquipmentBrand, "other">, Record<string, CodeInfo>> = {
  bmw: {
    "337": { g: "drive", f: "sport" },
    "33B": { g: "drive", f: "sport" },
    "402": { g: "comfort", f: "roof" },
    "403": { g: "comfort", f: "roof" },
    "407": { g: "comfort", f: "roof" },
    "552": { g: "safety", f: "lights" },
    "5A2": { g: "safety", f: "lights" },
    "5A4": { g: "safety", f: "lights" },
    "544": { g: "safety", f: "cruise" },
    "5DF": { g: "safety", f: "cruise" },
    "610": { g: "media", f: "hud" },
    "676": { g: "media", f: "audio" },
    "688": { g: "media", f: "audio" },
    "6F1": { g: "media", f: "audio" },
    "5DL": { g: "safety", f: "camera360" },
    "3AH": { g: "safety", f: "camera360" },
    "2VR": { g: "drive", f: "suspension" },
    "2VF": { g: "drive", f: "suspension" },
    "3AC": { g: "drive", f: "tow" },
    "3AB": { g: "drive", f: "tow" },
    "453": { g: "comfort", f: "seatsPremium" },
    "4MA": { g: "comfort", f: "seatsPremium" },
    "609": { g: "media", f: "navigation" },
    "5AS": { g: "safety" },
    "5AT": { g: "safety" },
    "5AU": { g: "safety" },
    "5DM": { g: "safety" },
    "5DN": { g: "safety" },
    "3AG": { g: "safety" },
    "508": { g: "safety" },
    "5AC": { g: "safety" },
    "2VB": { g: "safety" },
    "8TF": { g: "safety" },
    "6AC": { g: "safety" },
    "302": { g: "safety" },
    "258": { g: "safety" },
    "521": { g: "safety" },
    "459": { g: "comfort" },
    "481": { g: "comfort" },
    "494": { g: "comfort" },
    "248": { g: "comfort" },
    "534": { g: "comfort" },
    "430": { g: "comfort" },
    "4NE": { g: "comfort" },
    "775": { g: "comfort" },
    "4UR": { g: "comfort" },
    "319": { g: "comfort" },
    "323": { g: "comfort" },
    "6U3": { g: "media" },
    "6NW": { g: "media" },
    "6WD": { g: "media" },
    "6AE": { g: "media" },
    "6AK": { g: "media" },
    "205": { g: "drive" },
    "2TB": { g: "drive" },
    "715": { g: "drive" },
    "760": { g: "drive" },
    "1CA": { g: "other" },
    "8KA": { g: "other" },
    "230": { g: "other" },
  },
  mercedes: {
    "413": { g: "comfort", f: "roof" },
    "414": { g: "comfort", f: "roof" },
    "P31": { g: "drive", f: "sport" },
    "950": { g: "drive", f: "sport" },
    "233": { g: "safety", f: "cruise" },
    "239": { g: "safety", f: "cruise" },
    "463": { g: "media", f: "hud" },
    "810": { g: "media", f: "audio" },
    "642": { g: "safety", f: "lights" },
    "489": { g: "drive", f: "suspension" },
    "550": { g: "drive", f: "tow" },
    "218": { g: "safety" },
    "220": { g: "safety" },
    "235": { g: "safety" },
    "873": { g: "comfort" },
    "275": { g: "comfort" },
    "580": { g: "comfort" },
    "581": { g: "comfort" },
    "440": { g: "safety" },
  },
  vw: {
    "3FU": { g: "comfort", f: "roof" },
    "3FB": { g: "comfort", f: "roof" },
    "1M6": { g: "drive", f: "tow" },
    "1D2": { g: "drive", f: "tow" },
  },
  // Toyota / Lexus - OE build sheet kodi (7 cipari) nav zīmola nozīmes; klasificē pēc kategorijas (oem-build-sheet-equipment).
  toyota: {},
};

/**
 * Negatīvie kodi (03.12): «Without… / No… / Not… / Deletion of… / Omission of…», DE «Ohne… / Entfall…»,
 * LV «Bez… / Nav…», RU «Без… / Нет…» rindas sākumā; LV/EN arī «… nav iekļauts / not included».
 * Lookahead ar atstarpi - «Navigācija», «Bezvadu uzlāde», «Notebook» nav negatīvi.
 */
const NEGATIVE_START_RE =
  /^\s*(?:[A-Z]{2,4}\.\s+)?(?:without|w\/o|no|not|non(?!-?smok)|deletion(?: of)?|deleted|delete|omission(?: of)?|omitted|del\.|ohne|entfall|entfällt|kein|keine|bez|nav|neietver|без|нет|отсутствует)(?=[\s,:."'«(-]|$)/iu;
const NEGATIVE_ANY_RE =
  /\b(?:not (?:included|installed|fitted|available|supplied|provided|possible))\b|(?:^|\s)(?:nav|netiek)\s+(?:iekļaut|uzstādīt|uzklāt|piemērot|konfigurēt|nodrošināt|pieejam|iespējam|paredzēt|papildu)|[,-]\s*(?:deletion|elimination|entfall)\s*$|(?:^|\s)(?:nav|netiek|neietver)(?=\s|$)/iu;

/** OEM build sheet «Kategorija. Without / W/o / None / Not equipped / Without (…)» (Toyota / Lexus u.c.). */
const NEGATIVE_AFTER_DOT_RE =
  /^[\p{L}][^.]{1,60}\.\s+(?:without|w\/o|w\/out|none|nil|no|not (?:equipped|fitted|installed|available|applicable))(?=$|[\s(),;.:])/iu;

export function isNegativeEquipmentText(desc: string): boolean {
  const d = (desc ?? "").trim();
  if (!d) return false;
  return NEGATIVE_START_RE.test(d) || NEGATIVE_ANY_RE.test(d) || NEGATIVE_AFTER_DOT_RE.test(d);
}

/** Svarīgie negatīvie - «Nav aprīkots ar: …». Pārējos negatīvos klientam nerāda. */
const MISSING_RES: [MissingEquipmentId, RegExp][] = [
  ["tow", /trailer|tow|hitch|anhänge|piekab|sakab|фаркоп|прицеп/iu],
  ["navigation", /^(?!.*(?:cd|dvd|map|karte|kart|sd)).*(?:navi|навигац)/iu],
  ["parking", /park(?:ing)? (?:distance|aid|sensor|assist|pilot)|\bpdc\b|parktronic|einparkhilfe|parkošanās|sonar|парктроник|парков/iu],
  ["aircon", /air[- ]?con|climat(?:ronic|e control)|klimaanlage|klimaautomatik|kondicion|кондиционер|климат-контрол/iu],
  ["cruise", /cruise|tempomat|geschwindigkeitsregel|kruīz|круиз/iu],
  ["camera", /rear ?view camera|revers\w* camera|camera system|back monitor|rückfahrkamera|kameru sistēm|atpakaļ\S* kamer|камер\S* задн/iu],
  ["seatHeat", /seat heat|heated seat|sitzheiz|sēdekļu (?:sildī|apsild)|apsildām\S* sēdek|подогрев\S* сиден/iu],
];

/**
 * JS `\b` ir tikai ASCII: «izmērs» -> «rs» skaitās vārds («\bRS\b» trāpīja «Šasijas izmērs»).
 * Pārveido `\b` par Unicode vārda robežu.
 */
function ub(re: RegExp): RegExp {
  const B = "(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))";
  return new RegExp(re.source.replace(/\\b/g, B), re.flags.includes("u") ? re.flags : `${re.flags}u`);
}

/**
 * Stingri tehniskās rindas - pārbauda PIRMS opciju atslēgvārdiem
 * («quattro tipa plāksnītes», «piekabes sakabes kodējums», «Installation differentiation for transmission»).
 */
const STRONG_TECH_RE = ub(
  /installation (?:differentiation|control|parts)|differentiation|unterscheidung|diferenciācij|nameplate|name plate|type plate|lettering|decal|emblem|badge|typschild|schriftzug|plāksnīt|(?:nosaukum\S*|tipa|identifikācijas|īpaš\S*) plāksn|emblēm|uzlīm|kodējum|coding|codierung|preparation for|vorbereitung|sagatavošan|identification label|airbag ?label|identifikācijas|\blabels?\b|etiķet|(?:transmission|gear) indicator light|kontrollleuchte|gearshift boot|plastic (?:hand ?brake|gearshift)|plastmasas\S* pārnesumu|control code/iu);

/** Tehniskās / administratīvās / ražošanas rindas - vienmēr «Citi kodi» (ja nav atpazīta svarīga opcija). */
const TECH_RE = ub(
  /\b(?:oil (?:service|change)|service (?:interval|regime|contract)|longlife|wartungsintervall|co2|emission|homolog|country|länder|version|market|identif|weight range|suspension range|class differentiation|documentation|(?:owner'?s|operating|instruction) manual|manual in|bedienungsanleitung|instruction|information kit|language|sprach|left[- ]hand|right[- ]hand(?! traffic)|lhd|refrigerant|kältemittel|production|selection of cop|eu[- ]specific|coc|type approval|operating permit|options subset|component parts set|customi[sz]ed installation|carrier frequency|interference suppression|battery|batterie|\d+ ?ah\b|alternator|generator|tire mobility|tyre mobility|tire sealant|repair kit|reifenreparatur|(?<!adblue® ?²? )tank(?! with (?:greater|large|increased))|filler neck|fuel (?:system|quality|filling)|initial .*fuel|antifreeze|frostschutz|warning triangle|warndreieck|tool kit|bordwerkzeug|first aid|transport protection|transit|license plate|licence plate|kennzeichen|wheel bolts|radschrauben|pedal cluster|air duct|mass damper|speedometer sensor|reflectors?|horn|wiper (?:arms|blades)|hand ?brake lever|radiator grille|shock absorption|stabili[sz]er|special measures|standard(?! (?:suspension|navigation))|basic(?! (?:anti-?theft|alarm))|serien|series|manufacturer|voltage|warranty|garantie|jack|wheelbase|rear axle|front axle|axle weight|engine cover|exhaust (?:pipe|tailpipe)|tailpipe|paint coating|smoker|ashtray|special purpose|self-collection|delivery equipment|hot country|climatic zones|vehicle class|driving on the right|region|category|model year|on-board literature|bordliteratur|steuercode|displacement|car ident|hired cars|taxicab|converter|flange|repositioned|load ?index|change of model year|passenger car design|dealer directory|kilomet\S* speedo|speedometer with kilomet)\b|^\W*(?:europe|denmark|belgium|germany|latvia|limousine|hatchback|wagon(?:\/avant)?|\d doors)\W*$|uzstādīšanas|akumulator|alternator|ģenerator|degviel|uzpildes|antifrīz|tipa apstiprinājum|darbības atļauj|ekspluatācijas atļauj|apakškop|sastāvdaļu komplekt|informācijas komplekt|valodā|brīdinājuma trīsstūr|instrumentu komplekt|aptieciņ|tranzīta|transportēšanas|transporta aizsardz|numura zīm|riteņu skrūv|pedāļu|stabilizator|amortizācij|piedziņas konfigurācij|standarta|pamata|ražošanas|ražotājs|aukstuma aģent|spriegum|garantij|servisa intervāl|apkopes līgum|domkrat|izplūdes caurul|svara diapazon|piekare ar \d+ līmeņu|smēķētāj|dekoratīvās plēves|klimatiskās zonas|karstā klimata|braukšanai pa ceļa|kategorija|nesošā frekvence|vieglo automobiļu dizains|virsmas izskat|markas\/klases|riteņu bāze|ass slodz/iu);

/** Riepu rindas, kas ir tikai ražošanas dati (piegādātāji, zīmola specifikācija, etiķete, riepu dizains) - nevis aprīkojums. */
const TYRE_TECH_RE = ub(
  /(?:tires?|tyres?|riep\S*|reifen)\b[^.]*\b(?:suppliers?|brand|zīmol\S*|specification|specifikācij\S*|label|etiķet\S*|manufacturer|dizains|design \d|load ?index)|(?:suppliers?|label)\b[^.]*\b(?:tires?|tyres?)|(?:tires?|tyres?) inflation pressure label/iu,
);

/** Reāls aprīkojums, kaut arī apraksts līdzinās tehniskam (riepas / rezerves ritenis / riepu spiediens). */
const REAL_EQUIPMENT_RE = /spare wheel|folding wheel|rezerves riten|reserverad|notrad|tire pressure|tyre pressure|riepu spiedien|reifendruck|запасн\S* колес/iu;

const FEATURE_RES: [EquipmentFeatureId, RegExp][] = ([
  ["sport", /\bM[ -]?sport|M sporta|\bAMG\b|AMG[ -]?line|\bS[ -]?line\b|\bR[ -]?line\b|\bRS\b|sport(s)? ?(package|paket)|sporta pakete|\bGTI\b|\bST[ -]?line\b|\bN[ -]?line\b|\bGT[ -]?line\b/i],
  ["lights", /matrix|laser ?light|laser(scheinwerfer)?\b|adaptive (led|headl|light)|adaptīv\S* (led|lukt)|intelligent light|multibeam|pixel|LED[- ]?(headl|scheinw|hauptsch|lukt|lamp)|bi-?xenon|xenon|gas[- ]discharge|gasentladung|gāzizlād/i],
  ["cruise", /adaptive cruise|active cruise|distronic|stop ?& ?go|abstandsregel|\bACC\b|adaptīv\S* kruīz|kruīza kontrole ar/i],
  ["hud", /head[- ]?up|projekcijas displ/i],
  ["audio", /harman|kardon|bowers|wilkins|burmester|bang ?& ?olufsen|\bB ?& ?O\b|meridian|hi-?fi|premium (sound|audio)|soundsystem|surround sound|dynaudio|\bbose\b|beats audio|fender audio|canton|audi sound system/i],
  ["camera360", /360|surround view|top view|bird|area view|umgebungskamera|panoramic (view )?camera|panorāmas kamera|kameru sistēma/i],
  ["assist", /lane (?:keep\S*|assist\S*|departure|change|control)|active lane|blind[- ]?spot|side assist|spurhalte\S*|spurwechsel\S*|tot(?:er|wink)\S*|joslu (?:kontrol|asist|maiņ|uzturē|ievēro)\S*|aklās zonas|мертв\S* зон|полос\S* движен/i],
  ["suspension", /air suspension|airmatic|luftfeder|pneimatisk|adaptive (m )?(suspension|chassis|damp)|dynamic chassis|\bDCC\b|dynamic drive|active body control|magic body|adaptīv\S* (balst|piek|šasij)/i],
  ["awd", /xdrive|4matic|4-matic|quattro|4motion|all[- ]?wheel|four[- ]?wheel|allrad|pilnpiedz|četru riteņu piedziņ|\b4x4\b|\bAWD\b/i],
  ["tow", /\btow(?:bar| hitch|ing)|trailer (hitch|coupling)|anhängevorr|anhängerkupp|piekabes sakab|sakabes āķ|vilkšanas āķ/i],
  ["seatsPremium", /massage|masāž|ventilat\S* seat|seat ventil|sitzbelüft|sēdekļu ventil|active seat|multicontour|komfortsitz|comfort seats/i],
  ["powerDoors", /power sliding door|electric sliding door|elektrisch\S* schiebet[üu]r|elektrisk\S* bīdām\S* durv/i],
  ["navigation", /navigation (system|device)|navi(gation)? professional|navigationssystem|radio[- ]?navigation|\bcomand\b|\bRNS[ -]?\d|discover (pro|media|navigation)|navigācijas sistēm|навигацион/i],
  ["leather", /(leather|leder|nappa|napa|alcantara|vienna|dakota|merino|ādas|ādu|кож)\S*[^,;]*?(seat|upholster|polster|sitz|sēdek|interior|salon|cover|pārvalk|combination|kombination|сиден)|(seat|upholster|polster|sitz|sēdek|pārvalk|сиден)\S*[^,;]*?(leather|leder|nappa|napa|alcantara|ādas|кож)|^\W*(?:full leather|full leder|vollleder|leather|leder|ādas salons)/i],
  ["climate", /climatronic|thermotronic|automatic (climate|air[- ]?con|a\/?c)|climate control|klimaautomatik|automatische klimatisierung|\b[234][- ]?zone|klimata kontrol|automātisk\S* klimat|климат-контрол/i],
  ["camera", /rear ?view camera|revers\w* camera|rear camera|backup camera|rückfahrkamera|atpakaļskata kamer|atpakaļgaitas kamer|камер\S* задн|park(ing)? camera/i],
  ["parking", /park(ing)? distance control|\bPDC\b|park ?assist|parking (aid|sensor|assistant|pilot|guidance|package)|parkēšanas pakete|parktronic|park ?pilot|einparkhilfe|parkošanās (attāluma|sensor|palīg|kontrol)|парктроник/i],
  ["gearbox", /\bDSG\b|direct[- ]shift|dual[- ]clutch|doppelkupplung|automatic (transmission|gearbox)|automatik(getriebe)?|steptronic|tiptronic|s[- ]tronic|\d+G-tronic|automātisk\S* pārnesumkārb|robotizēt\S* pārnesumkārb|автомат\S* (кпп|коробк)/i],
  ["keyless", /keyless|kessy|comfort access|komfortzugang|smart key|advanced key|bezatslēg|бесключ/i],
  ["seatHeat", /seat heat|heated (front |rear )?seats|heated .*seats|sitzheizung|sēdekļu (sildī|apsild)|apsildām\S* sēdek|подогрев\S* сиден/i],
  ["alloys", /alloy wheel|light[- ]alloy|alu(minium)?[- ]?(wheel|rim|felge)|leichtmetall|vieglmetāla (disk|riteņ)|lieto disk|литые диск/i],
  ["cruiseBasic", /cruise control|tempomat|geschwindigkeitsregelanlage|kruīza kontrol|круиз/i],
] as [EquipmentFeatureId, RegExp][]).map(([f, re]) => [f, ub(re)]);

const GROUP_RES: [Exclude<EquipmentGroupId, "other">, RegExp][] = ([
  ["media", /navi|radio|audio|sound|speaker|skaļ|lautspr|display|displej|cockpit|carplay|android auto|bluetooth|telephon|telefon|phone|usb|wlan|wi-?fi|connect|internet|\bdab\b|\btv\b|media|multimed|wireless charg|bezvadu|uzlād|ladeschale|voice|sprachsteuer|apps|remote services|teleservice|hotspot|hud|head[- ]?up|infotain/i],
  ["comfort", /seat|sēdek|sitz|heat(ed|ing)|apsild|heiz|ventil|massage|climat|klimat|air ?con|kondicion|steering wheel|stūre|lenkrad|leather|āda|leder|upholster|polster|trim|apdare|dekor|interior|salon|innen|mirror|spogu|spiegel|garage|garāž|ambient|headlin|himmel|griest|sun ?blind|rollo|armrest|armlehne|roku balst|keyless|comfort access|komfort|soft[- ]?close|tailgate|heckklappe|bagāž|boot|window|fenster|logu|sunshade|floor mat|parking heater|standheiz|webasto|storage|ablage|roof|dach|jumt|lūka|cup ?holder|lighting/i],
  ["safety", /assist|camera|kamera|park|\bpdc\b|sensor|airbag|alarm|signaliz|emergency|e-?call|lane|spur|blind|tot[- ]?winkel|tyre pressure|tire pressure|reifendruck|riepu spied|run-?flat|night vision|isofix|collision|pedestrian|gājēj|rain|regen|lietus|high[- ]?beam|fernlicht|tālo gaismu|drošīb|safety|sicherheit|immobil|warn|headl|scheinw|lukt|light|licht|cruise|tempomat|distronic|abstand|fog|miglas/i],
  ["drive", /transmission|gearbox|getriebe|ātrumkārb|automatic|automatik|steptronic|dsg|s tronic|tiptronic|engine|motor|dzinēj|suspension|chassis|fahrwerk|šasij|brake|bremse|brem|wheel|rim|felge|disk|tyre|tire|reifen|riep|xdrive|4matic|quattro|4motion|diff|exhaust|auspuff|izplūd|sport|aero|bumper|stoßf|bufer|paint|lack|krāsa|colou?r|metallic|metāl|shadow ?line|rail|reling|reliņ|tow|hitch|anhänger|sakab|spoiler|body|karosser|virsbūv|steering|lenkung|stūrēš|axle|achse|tilts|\bdrive\b|antrieb|piedziņ|tank|battery|akumul|batterie|charging cable|ladekabel|heat pump|wärmepumpe|siltumsūkn/i],
] as [Exclude<EquipmentGroupId, "other">, RegExp][]).map(([g, re]) => [g, ub(re)]);


/** Nepārprotamie (pirms GROUP_RES - «Central locking with radio remote control» nav multimēdijs, «Driver's air bag» nav dzinējs). */
const GROUP_PRE: [Exclude<EquipmentGroupId, "other">, RegExp][] = ([
  ["safety", /brake assist|emergency brak|collision|brīdinājum|avārijas bremz|front assist|immobili[sz]|imobilaiz|wegfahrsperre|air ?bag|gaisa spilven|seat ?belt|drošības jost|\bbelt\b|stabili[sz]ation|stability|stabilitātes|\bESP\b|\bESC\b|\bDSC\b|hill (hold|descent|start)|braukšanai kalnā|head ?rest|head restraint|pagalv|driver alert|brīdināšanas sistēm|active (protection|guard)|theft protection|fire extinguisher|ugunsdzēs|cornering (light|illumination|lamp)|curve illumination|pagrieziena signāl/i],
  ["drive", /disc brake|disk brake|\bbrakes?\b(?! assist)|bremsscheib|disku bremz|bremžu disk/i],
  ["comfort", /central locking|centrālā atslēg|zentralverriegel|locking system|bloķēšanas sistēm|remote control key|glove|cimdu|lumbar|jostasvietas/i],
] as [Exclude<EquipmentGroupId, "other">, RegExp][]).map(([g, re]) => [g, ub(re)]);

/** Papildu atslēgvārdi (pēc GROUP_RES) - lai reālais aprīkojums nenonāk «Citi kodi». */
const GROUP_POST: [Exclude<EquipmentGroupId, "other">, RegExp][] = ([
  ["media", /antenna|antena|interface|interfeiss|\bdvd\b|\bcd\b|tālruņ|voice|balss vad|traffic information|concierge|on-board monitor|operating area|instrument (panel|cluster|insert)|instrumentu (panel|kop)|speedo|spidometr/i],
  ["comfort", /(innovation|business|equipment|comfort|technology|premium|convenience|winter|lighting|storage) package|\blogi\b|tonēt|tinted|privacy|beverage|cup ?holder|dzērien|luggage|cargo|kravas|net partition|trunk|tailgate|sun ?(protection|visor)|saules aizsarg|glass|glazing|stikl|\blogs\b|\blogu\b|heater|sildītāj|socket|ligzd|storage|glabāšanas|nodalījum|\bkey\b|atslēg|door|durv|cent(er|re) console|konsol|apgaismojum|\blamp\b|noise|trokšņ|scuff|wiper|tīrītāj|(pollen|allergen|cabin|dust|alergēn|putekšņ)\S* ?filt/i],
  ["drive", /manual (transmission|gearbox)|pārnesumkārb|\beco\b|start ?\/? ?stop|direct start|particulate|propulsion|hybrid|\bphev\b|servotronic|driving (profile|package)|chrome|hroma|high gloss|līstes|snow grid|reinforcement|outer skin/i],
] as [Exclude<EquipmentGroupId, "other">, RegExp][]).map(([g, re]) => [g, ub(re)]);

/** Opcijas «nepilnīgie» (piederumi) - nav svarīgais aprīkojums, pat ja vārds sakrīt. */
const FEATURE_EXCLUDE: Partial<Record<EquipmentFeatureId, RegExp>> = {
  gearbox: /indicator|boot|knob|lever|handle|installation|gearshift|shift paddle|paddl|buttons|valve|converter|oil|fluid|poga|rokturis|kontrollleuchte|schaltknauf|steering|stūr|lenkrad/i,
  leather: /steering|stūr|lenkrad|gear ?(shift|knob|lever)|pārnesum|handbrake|knob|poga|key/i,
  alloys: /cover|trim|apdar|kappe/i,
  navigation: /preparation|vorbereitung|sagatavo|map update|sd card|karte/i,
  cruiseBasic: /adaptive|active|distronic/i,
  assist: /preparation|vorbereitung|sagatavo|warning light|indicator/i,
  seatHeat: /washer|nozzle|sprausl|mirror|spogu|window|logs|steering|stūr/i,
  awd: /transmission|gearbox|getriebe|pārnesumkārb|configuration for|plāksn|badge/i,
};

function featureOf(desc: string): EquipmentFeatureId | null {
  if (textIndicatesSunroof(desc)) return "roof";
  for (const [f, re] of FEATURE_RES) {
    if (!re.test(desc)) continue;
    if (FEATURE_EXCLUDE[f]?.test(desc)) continue;
    return f;
  }
  return null;
}

function groupOfFeature(f: EquipmentFeatureId): Exclude<EquipmentGroupId, "other"> {
  if (f === "roof" || f === "seatsPremium" || f === "powerDoors" || f === "leather" || f === "climate" || f === "keyless" || f === "seatHeat") return "comfort";
  if (f === "audio" || f === "hud" || f === "navigation") return "media";
  if (f === "lights" || f === "cruise" || f === "cruiseBasic" || f === "camera360" || f === "assist" || f === "camera" || f === "parking") return "safety";
  return "drive";
}

/** Grupa pēc teksta: prioritāšu noteikumi (lib/equipment-group-rules.ts), tad vecie atslēgvārdi; citādi «other». */
function groupOfText(desc: string): EquipmentGroupId {
  return (
    groupOfEquipmentText(desc)?.group ??
    GROUP_PRE.find(([, re]) => re.test(desc))?.[0] ??
    GROUP_RES.find(([, re]) => re.test(desc))?.[0] ??
    GROUP_POST.find(([, re]) => re.test(desc))?.[0] ??
    "other"
  );
}

/** Toyota / Lexus OE build sheet kods - 7 cipari («0069024»). */
const OE_BUILD_SHEET_CODE_RE = /^\d{7}$/;

export function classifyEquipmentItem(item: EquipmentItem, brand: EquipmentBrand): ClassifiedEquipment {
  const code = normalizeEquipmentCode(item.code, brand);
  const desc = (item.description ?? "").trim();
  // OEM build sheet «Kategorija. Vērtība» - tīrs nosaukums, negatīvie, tehniskie (03.12, Lexus LM).
  const bs = desc
    ? cleanBuildSheetEquipment(desc, { toyota: brand === "toyota" || OE_BUILD_SHEET_CODE_RE.test(code), hasCode: !!code })
    : null;
  if (bs) {
    const label = bs.label && bs.label !== desc ? bs.label : undefined;
    const base = { ...item, ...(label ? { label } : {}) };
    if (bs.negative) return { ...base, group: "other", feature: null, negative: true };
    if (bs.tech) return { ...base, group: "other", feature: null, tech: true };
    const text = bs.label || desc;
    const strongTech = !bs.known && STRONG_TECH_RE.test(text);
    if (strongTech) return { ...base, group: "other", feature: null, tech: true };
    // Vārdnīcā zināmām kategorijām opcija tikai skaidri norādīta (LED lukturi / joslu asistents Toyota ir bāzes aprīkojums).
    const feature = bs.feature !== undefined ? bs.feature : bs.known ? null : featureOf(text);
    if (!bs.known && !feature && TECH_RE.test(text) && !REAL_EQUIPMENT_RE.test(text)) {
      return { ...base, group: "other", feature: null, tech: true };
    }
    const group: EquipmentGroupId = bs.group ?? (feature ? groupOfFeature(feature) : groupOfText(text));
    return { ...base, group, feature };
  }
  if (isNegativeEquipmentText(desc)) return { ...item, group: "other", feature: null, negative: true };
  const known = brand !== "other" && code ? CODE_TABLE[brand][code] : undefined;
  // Kodu tabula der tikai tad, ja apraksts tai neiebilst: Mercedes / BMW kodu nozīme mainās pa sērijām
  // (04.12: «7-hole light-alloy wheels» ar kodu 642 nonāca «lukturos»). Skaidrs apraksta noteikums uzvar.
  const byText = known && desc ? groupOfEquipmentText(desc) : null;
  if (known && !(byText && !byText.weak && known.g !== "other" && byText.group !== known.g)) {
    // Zināmam kodam bez svarīgās opcijas - pārbauda aprakstu (piem. Mercedes 581 «Automatic climate control»).
    const f = known.f ?? (known.g !== "other" && desc && !STRONG_TECH_RE.test(desc) ? featureOf(desc) : null);
    return { ...item, group: known.g, feature: f, tech: known.g === "other" || undefined };
  }
  if (!desc || STRONG_TECH_RE.test(desc)) return { ...item, group: "other", feature: null, tech: true };
  const feature = featureOf(desc);
  if (feature) return { ...item, group: groupOfFeature(feature), feature };
  if ((TECH_RE.test(desc) || TYRE_TECH_RE.test(desc)) && !REAL_EQUIPMENT_RE.test(desc)) return { ...item, group: "other", feature: null, tech: true };
  return { ...item, group: groupOfText(desc), feature: null };
}

export type EquipmentFeatureCategory = "package" | "safety" | "comfort" | "media" | "technical";

/**
 * Svarīgo opciju kategorijas un svari (lielāks - vērtīgāks; secība = augšējo joslu secība).
 * Mainot - atjauno arī docs/aprikojums-izceltas-opcijas.md.
 */
export const EQUIPMENT_FEATURE_PRIORITY: readonly { feature: EquipmentFeatureId; category: EquipmentFeatureCategory; weight: number }[] = [
  { feature: "sport", category: "package", weight: 100 }, // M Sport, S line, AMG Line, R-Line, RS, GTI
  { feature: "roof", category: "comfort", weight: 95 }, // panorāmas / stikla jumts, lūka
  { feature: "lights", category: "technical", weight: 90 }, // LED / Matrix / Laser / Xenon
  { feature: "cruise", category: "safety", weight: 88 }, // ACC, Distronic, Stop&Go
  { feature: "hud", category: "media", weight: 85 }, // Head-Up displejs
  { feature: "audio", category: "media", weight: 82 }, // Harman Kardon, B&O, Burmester, Bose
  { feature: "camera360", category: "safety", weight: 80 }, // 360° / Surround View
  { feature: "assist", category: "safety", weight: 78 }, // joslu / aklās zonas asistents
  { feature: "suspension", category: "technical", weight: 76 }, // pneimopiekare, adaptīvā šasija
  { feature: "awd", category: "technical", weight: 74 }, // xDrive, 4MATIC, quattro, 4Motion
  { feature: "navigation", category: "media", weight: 72 }, // navigācijas sistēma
  { feature: "powerDoors", category: "comfort", weight: 71 }, // elektriskas bīdāmās durvis (Lexus LM, minivens)
  { feature: "seatsPremium", category: "comfort", weight: 70 }, // ventilācija, masāža, komforta sēdekļi
  { feature: "leather", category: "comfort", weight: 68 }, // ādas salons
  { feature: "climate", category: "comfort", weight: 66 }, // Climatronic, 2-4 zonu klimata kontrole
  { feature: "camera", category: "safety", weight: 62 }, // atpakaļskata kamera
  { feature: "parking", category: "safety", weight: 60 }, // PDC / parkošanās sensori
  { feature: "gearbox", category: "technical", weight: 58 }, // automāts (DSG, Steptronic, G-Tronic)
  { feature: "keyless", category: "comfort", weight: 56 }, // Keyless / Comfort Access
  { feature: "seatHeat", category: "comfort", weight: 54 }, // sēdekļu apsilde
  { feature: "tow", category: "technical", weight: 50 }, // sakabe
  { feature: "alloys", category: "technical", weight: 40 }, // vieglmetāla diski
  { feature: "cruiseBasic", category: "safety", weight: 38 }, // parastā kruīza kontrole
];

/** Augšējo joslu secība (vērtīgākās pirmās) - no svariem. */
const FEATURE_ORDER: EquipmentFeatureId[] = [...EQUIPMENT_FEATURE_PRIORITY]
  .sort((a, b) => b.weight - a.weight)
  .map((p) => p.feature);

/** Ja ir vērtīgākā opcija, vienkāršo nerāda (ACC > parastā kruīza kontrole, 360 > atpakaļskata kamera). */
const FEATURE_DOMINATED_BY: Partial<Record<EquipmentFeatureId, EquipmentFeatureId>> = {
  cruiseBasic: "cruise",
  camera: "camera360",
};

/**
 * Manuālās izcelšanas atslēga - kods + apraksts tā, kā rinda redzama adminā «Komplektācija» tabulā
 * (BMW «S0337A» un «337» - viena atslēga). Glabā melnrakstā `auto_records.equipmentHighlights`.
 */
export function equipmentHighlightKey(code: string, description: string): string {
  const c = (code ?? "").trim().toUpperCase().replace(/\s+/g, "").replace(/^S0?(?=[0-9][0-9A-Z]{2}A?$)/, "").replace(/^([0-9][0-9A-Z]{2})A$/, "$1");
  const d = (description ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return `${c}|${d}`.slice(0, 200);
}

export type EquipmentHighlightMap = Record<string, EquipmentHighlightOverride>;

/** Melnraksta karte (tikai «on» / «off» vērtības, ierobežots izmērs). */
export function normalizeEquipmentHighlightMap(raw: unknown): EquipmentHighlightMap | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: EquipmentHighlightMap = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k || k.length > 200 || (v !== "on" && v !== "off")) continue;
    out[k] = v;
    if (++n >= 400) break;
  }
  return n > 0 ? out : undefined;
}

export function equipmentHighlightFor(
  map: EquipmentHighlightMap | null | undefined,
  code: string,
  description: string,
): EquipmentHighlightOverride | undefined {
  if (!map) return undefined;
  return map[equipmentHighlightKey(code, description)];
}

export const EQUIPMENT_HIGHLIGHTS_MAX = 6;
/** Manuāli izceltās (admins) - rāda visas līdz šim skaitam (automātiskās tikai līdz 6 kopā). */
export const EQUIPMENT_HIGHLIGHTS_MANUAL_MAX = 12;
/** Mazāk opciju - grupēšana nav vajadzīga, rāda vienkāršu sarakstu (bez joslām). */
export const EQUIPMENT_GROUPING_MIN = 8;
/** «Citi kodi» klientam - ne vairāk (pārējie «+N citi kodi»; visi kodi paliek adminā). */
export const EQUIPMENT_OTHER_MAX = 8;

function descKey(i: EquipmentItem & { label?: string }): string {
  return (i.label ?? i.description).trim().toLowerCase().replace(/^[a-z]{2,4}\.\s+/, "").replace(/\s+/g, " ");
}

/** Klientam rādāmais nosaukums: tīrais (build sheet) vai oriģinālais apraksts. */
export function equipmentDisplayName(i: EquipmentItem & { label?: string }): string {
  return (i.label ?? "").trim() || i.description.trim();
}

export function buildEquipmentLayout(items: readonly EquipmentItem[], makeModel: string): EquipmentLayout {
  const brand = equipmentBrandOf(makeModel);
  const all = items.filter((i) => (i.code ?? "").trim() || (i.description ?? "").trim()).map((i) => classifyEquipmentItem(i, brand));
  const negatives = all.filter((i) => i.negative);
  const positives = all.filter((i) => !i.negative);
  // Dublikāti (piem. VW 9AK un PH2 «Air conditioning Climatronic») - klientam vienreiz.
  const seenDesc = new Map<string, ClassifiedEquipment>();
  const unique = positives.filter((i) => {
    const k = descKey(i);
    if (!k) return true;
    const kept = seenDesc.get(k);
    if (kept) {
      // Admina izvēle uz dublikāta attiecas uz rādīto rindu.
      if (i.highlight && !kept.highlight) kept.highlight = i.highlight;
      return false;
    }
    seenDesc.set(k, i);
    return true;
  });
  // 1) Admina manuāli izceltās - vienmēr augšā (negatīvie nekad nav aprīkojums).
  const highlights: ClassifiedEquipment[] = unique
    .filter((i) => i.highlight === "on" && (i.description.trim() || i.code.trim()))
    .slice(0, EQUIPMENT_HIGHLIGHTS_MANUAL_MAX);
  const seen = new Set<EquipmentFeatureId>(highlights.flatMap((i) => (i.feature ? [i.feature] : [])));
  // 2) Automātiski pēc svara, līdz EQUIPMENT_HIGHLIGHTS_MAX kopā; «off» rindas nekad.
  const autoOk = (i: ClassifiedEquipment) => i.highlight !== "off" && !i.tech && i.description.trim();
  for (const f of FEATURE_ORDER) {
    if (highlights.length >= EQUIPMENT_HIGHLIGHTS_MAX) break;
    if (seen.has(f)) continue;
    const dom = FEATURE_DOMINATED_BY[f];
    if (dom && (seen.has(dom) || unique.some((i) => i.feature === dom && autoOk(i)))) continue;
    const hit = unique.find((i) => i.feature === f && autoOk(i) && !highlights.includes(i));
    if (hit) {
      highlights.push(hit);
      seen.add(f);
    }
  }
  const rest = unique.filter((i) => !highlights.includes(i));
  const groups = (["safety", "comfort", "media", "drive"] as const)
    .map((id) => ({ id, items: rest.filter((i) => i.group === id) }))
    .filter((g) => g.items.length > 0);
  const otherAll = rest.filter((i) => i.group === "other");
  const other = [...otherAll.filter((i) => !i.tech), ...otherAll.filter((i) => i.tech)];
  const positiveText = positives.map((i) => `${i.description} ${i.label ?? ""}`).join("\n");
  const missing: MissingEquipmentId[] = [];
  for (const [id, re] of MISSING_RES) {
    if (!negatives.some((n) => re.test(n.description) || (n.label ? re.test(n.label) : false))) continue;
    // Ja ir pozitīva tā pati opcija (piem. «Without CD/DVD for navigation», bet ir navigācija) - nerāda.
    const posFeature: EquipmentFeatureId[] =
      id === "aircon" ? ["climate"] : id === "cruise" ? ["cruise", "cruiseBasic"] : id === "camera" ? ["camera", "camera360"] : [id as EquipmentFeatureId];
    if (positives.some((p) => p.feature && posFeature.includes(p.feature))) continue;
    if (id === "aircon" && /air[- ]?con|klimaanlage|kondicion|climat(?:ronic|e control)/i.test(positiveText)) continue;
    missing.push(id);
  }
  const equipmentCount = highlights.length + groups.reduce((n, g) => n + g.items.length, 0);
  return { highlights, groups, other, missing, total: all.length, equipmentCount, negativeCount: negatives.length };
}

/** Dīlera rinda pēc sadalīšanas (viena pozīcija) + oriģinālās rindas indekss. */
export type DealerEquipmentItem = EquipmentItem & { line: number };

/**
 * Dīlera «Komplektācija» rindas -> PDF pozīcijas (24.11 audits #34: «S0» atliekas un salipušas rindas atsevišķi).
 * Admina zvaigzne attiecas uz rindas pirmo pozīciju. Tas pats ceļš PDF un admin skatā.
 */
export function dealerEquipmentItemsFromLines(
  lines: readonly { code: string; description: string }[],
  highlights?: EquipmentHighlightMap | null,
): DealerEquipmentItem[] {
  const out: DealerEquipmentItem[] = [];
  lines.forEach((l, line) => {
    if (!(l.code ?? "").trim() && !(l.description ?? "").trim()) return;
    const code = l.code.trim().replace(/^S0?(?=[0-9][0-9A-Z]{2}$)/, "");
    const [first = "", ...rest] = splitEquipmentText(l.description);
    const highlight = equipmentHighlightFor(highlights, l.code, l.description);
    out.push({ code, description: first, line, ...(highlight ? { highlight } : {}) });
    for (const d of rest) out.push({ code: "", description: d, line });
  });
  return out;
}

/**
 * Adminam «Komplektācija»: rindas veids pēc tās pašas klasifikācijas, ko lieto PDF.
 * «negative» (Without / Bez / W/o) - nav aprīkojums, nekad nav izceļams; «tech» - tehniska / nevērtīga rinda
 * (Speedometer. Km/h, Key plate…); «normal» - parasts aprīkojums. Rinda ar vairākām pozīcijām - pēc pirmās.
 */
export type DealerEquipmentRowKind = "normal" | "negative" | "tech";

export function dealerEquipmentRowKind(line: { code: string; description: string }, makeModel: string): DealerEquipmentRowKind {
  const first = dealerEquipmentItemsFromLines([line])[0];
  if (!first) return "normal";
  const c = classifyEquipmentItem(first, equipmentBrandOf(makeModel));
  return c.negative ? "negative" : c.tech ? "tech" : "normal";
}

/** Adminam: kuras rindas šobrīd ir PDF svarīgākajā aprīkojumā (automātiski vai manuāli). */
export function dealerEquipmentHighlightedLines(
  lines: readonly { code: string; description: string }[],
  makeModel: string,
  highlights?: EquipmentHighlightMap | null,
): Set<number> {
  const items = dealerEquipmentItemsFromLines(lines, highlights);
  const layout = buildEquipmentLayout(items, makeModel);
  const out = new Set<number>();
  for (const h of layout.highlights) {
    const line = (h as ClassifiedEquipment & { line?: number }).line;
    if (typeof line === "number") out.add(line);
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Ikonas (bez rāmja un fona apļa)                                             */
/* -------------------------------------------------------------------------- */

const ICON_PATHS: Record<EquipmentFeatureId, string> = {
  sport: '<path d="M4 15a8 8 0 0 1 16 0"/><path d="M12 15l4-5"/><path d="M4 19h16"/>',
  roof: '<rect x="5" y="3" width="14" height="18" rx="4"/><rect x="8" y="7" width="8" height="7" rx="1.5"/>',
  lights: '<path d="M10 6c-4 0-6 2.7-6 6s2 6 6 6c1.5 0 2-1 2-3V9c0-2-.5-3-2-3z"/><path d="M15 8h5M15 12h5M15 16h5"/>',
  cruise: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l3-5"/><path d="M8 20h8"/>',
  hud: '<path d="M3 17l3-11h12l3 11z"/><path d="M9 10h6M10 13h4"/>',
  assist: '<path d="M7 21L10 3M17 21L14 3"/><path d="M12 7v2M12 12v2M12 17v2"/>',
  audio: '<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.5" r="1"/>',
  camera360: '<path d="M4 12a8 4 0 0 0 16 0"/><path d="M4 12a8 4 0 0 1 16 0"/><circle cx="12" cy="12" r="2"/>',
  suspension: '<path d="M12 3v3M12 18v3"/><path d="M8 7l8 2-8 2 8 2-8 2 8 2"/>',
  awd: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6h7M8.5 18h7M12 6v12"/>',
  tow: '<path d="M4 8h9v6"/><circle cx="16" cy="16" r="3"/><path d="M13 14l1 1"/>',
  powerDoors: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/><path d="M15 12h4M17 10l2 2-2 2"/>',
  seatsPremium: '<path d="M7 4h5a2 2 0 0 1 2 2v7H9a2 2 0 0 1-2-2z"/><path d="M5 13h12a2 2 0 0 1 2 2v1H7a2 2 0 0 1-2-2z"/><path d="M8 16v4M16 16v4"/>',
  navigation: '<path d="M12 2l7 19-7-4-7 4z"/>',
  leather: '<path d="M7 4h5a2 2 0 0 1 2 2v7H9a2 2 0 0 1-2-2z"/><path d="M5 13h12a2 2 0 0 1 2 2v1H7a2 2 0 0 1-2-2z"/><path d="M8 16v4M16 16v4"/><path d="M9.5 7.5h2M9.5 10h2"/>',
  climate: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M9 7l1.5-3h3L15 7"/>',
  parking: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>',
  gearbox: '<circle cx="6" cy="5" r="1.5"/><circle cx="12" cy="5" r="1.5"/><circle cx="18" cy="5" r="1.5"/><path d="M6 6.5v12M12 6.5v12M18 6.5V12H6"/>',
  keyless: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
  seatHeat: '<path d="M7 4h5a2 2 0 0 1 2 2v7H9a2 2 0 0 1-2-2z"/><path d="M5 13h12a2 2 0 0 1 2 2v1H7a2 2 0 0 1-2-2z"/><path d="M8 16v4M16 16v4"/><path d="M17 3c-1 1 1 2 0 3M20 3c-1 1 1 2 0 3"/>',
  alloys: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21"/>',
  cruiseBasic: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l3-5"/><path d="M8 20h8"/>',
};

/** Manuāli izceltai rindai bez atpazītas opcijas - neitrāla atzīme. */
const ICON_GENERIC = '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>';

export function equipmentFeatureIconSvg(f: EquipmentFeatureId | null): string {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f ? ICON_PATHS[f] : ICON_GENERIC}</svg>`;
}

/* -------------------------------------------------------------------------- */
/* HTML                                                                        */
/* -------------------------------------------------------------------------- */

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function codeHtml(code: string): string {
  const c = code.trim();
  return c ? `<span class="pdf-eqx-code">${esc(c)}</span>` : "";
}

function rowHtml(i: EquipmentItem & { label?: string }): string {
  const d = equipmentDisplayName(i) || i.code.trim();
  return `<li class="pdf-eqx-li"><span class="pdf-eqx-nm">${esc(d)}</span>${i.description.trim() ? codeHtml(i.code) : ""}</li>`;
}

/**
 * Grupētais aprīkojums (variants A). `items` - jau sadalīti (kods + viens apraksts katrā rindā);
 * `highlight` («on» / «off») - admina manuālā izvēle.
 * Maz opciju (< EQUIPMENT_GROUPING_MIN) - viens divkolonnu saraksts bez grupām.
 */
export function buildGroupedEquipmentPdfHtml(
  items: readonly EquipmentItem[],
  opts: { makeModel?: string; lang?: ClientReportLang } = {},
): string {
  const lang = opts.lang ?? "lv";
  const layout = buildEquipmentLayout(items, opts.makeModel ?? "");
  if (layout.total === 0) return "";
  const shownCount = layout.total < EQUIPMENT_GROUPING_MIN ? layout.total - layout.negativeCount : layout.equipmentCount;
  const head = `<p class="pdf-subhead pdf-eqx-head"><span>${esc(equipmentT("title", lang))}</span>${
    shownCount > 0 ? `<span class="pdf-eqx-count">${shownCount} ${esc(equipmentT("options", lang))}</span>` : ""
  }</p>`;
  const missing = layout.missing.length
    ? `<p class="pdf-eqx-miss"><span class="pdf-eqx-lab">${esc(equipmentT("missing", lang))}</span>${esc(
        layout.missing.map((m) => MISSING_EQUIPMENT_TX[m][lang] || MISSING_EQUIPMENT_TX[m].lv).join(", "),
      )}</p>`
    : "";
  if (layout.total < EQUIPMENT_GROUPING_MIN) {
    // Maz rindu - viens saraksts, bet negatīvos nerāda kā aprīkojumu.
    const brand = equipmentBrandOf(opts.makeModel ?? "");
    const flat = items
      .filter((i) => i.code.trim() || i.description.trim())
      .map((i) => classifyEquipmentItem(i, brand))
      .filter((i) => !i.negative);
    if (flat.length === 0 && !missing) return "";
    return `<div class="pdf-eqx" data-eq-layout="flat">${head}${flat.length ? `<ul class="pdf-eqx-ul">${flat.map(rowHtml).join("")}</ul>` : ""}${missing}</div>`;
  }
  const hl = layout.highlights.length
    ? `<div class="pdf-eqx-hl"><p class="pdf-eqx-lab">${esc(equipmentT("highlights", lang))}</p><div class="pdf-eqx-sig">${layout.highlights
        .map(
          (i) =>
            `<div class="pdf-eqx-sr"><span class="pdf-eqx-ico">${equipmentFeatureIconSvg(i.feature)}</span><b>${esc(equipmentDisplayName(i) || i.code.trim())}</b>${i.description.trim() ? codeHtml(i.code) : ""}</div>`,
        )
        .join("")}</div></div>`
    : "";
  const groups = layout.groups.length
    ? `<div class="pdf-eqx-gb">${layout.groups
        .map(
          (g) =>
            `<section class="pdf-eqx-g"><p class="pdf-eqx-gl"><span class="pdf-eqx-dot"></span><span>${esc(equipmentT(g.id, lang))}</span><span class="pdf-eqx-gn">${g.items.length}</span></p><ul class="pdf-eqx-ul">${g.items.map(rowHtml).join("")}</ul></section>`,
        )
        .join("")}</div>`
    : "";
  // «Citi kodi» kompakti: nezināmie (ne tehniskie) - ne vairāk par EQUIPMENT_OTHER_MAX; tehniskos klientam tikai saskaita
  // (visi kodi paliek adminā).
  const otherPlain = layout.other.filter((i) => !i.tech);
  const otherShown = otherPlain.slice(0, EQUIPMENT_OTHER_MAX);
  const otherMore = otherPlain.length - otherShown.length;
  const techCount = layout.other.length - otherPlain.length;
  const otherParts = otherShown.map(
    (i) => `<span class="pdf-eqx-oi">${esc(equipmentDisplayName(i) || i.code.trim())}${i.description.trim() ? codeHtml(i.code) : ""}</span>`,
  );
  const plus = otherShown.length ? "+" : "";
  if (otherMore > 0) otherParts.push(`<span class="pdf-eqx-more">+${otherMore} ${esc(equipmentT("moreCodes", lang))}</span>`);
  if (techCount > 0) otherParts.push(`<span class="pdf-eqx-more">${plus}${techCount} ${esc(equipmentT("techCodes", lang))}</span>`);
  const other = otherParts.length
    ? `<p class="pdf-eqx-oth"><span class="pdf-eqx-lab">${esc(equipmentT("other", lang))}</span>${otherParts.join('<span class="pdf-eqx-sep"> · </span>')}</p>`
    : "";
  return `<div class="pdf-eqx" data-eq-layout="grouped">${head}${hl}${groups}${missing}${other}</div>`;
}

/** Variants A (03.12): tikai pelēkie toņi tekstam; ikonas zilas; plānas līnijas; bez kreisajām joslām. */
export const EQUIPMENT_PDF_CSS = `
.pdf-eqx{margin:0;color:#0F172A;}
.pdf-eqx-hl{break-inside:avoid;page-break-inside:avoid;}
.pdf-eqx-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;}
.pdf-eqx-count{font-size:9.5px;font-weight:600;letter-spacing:0;text-transform:none;color:#64748B;}
.pdf-eqx-lab{display:block;margin:2px 0 6px;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;}
.pdf-eqx-code{flex:none;margin-left:8px;font-size:8px;font-weight:500;color:#94A3B8;font-variant-numeric:tabular-nums;letter-spacing:.02em;white-space:nowrap;}
.pdf-eqx-sig{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0 0 14px;}
.pdf-eqx-sr{display:flex;align-items:center;gap:10px;border-radius:8px;padding:9px 11px;background:#F1F5F9;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-eqx-sr b{flex:1;min-width:0;font-size:11.5px;font-weight:650;color:#0F172A;line-height:1.3;}
.pdf-eqx-sr .pdf-eqx-code{font-size:8.5px;}
.pdf-eqx-ico{display:grid;place-items:center;flex:none;color:#0061D2;}
.pdf-eqx-ico svg{width:20px;height:20px;}
.pdf-eqx-gb{display:block;}
.pdf-eqx-g{margin:0 0 12px;}
.pdf-eqx-gl{display:flex;align-items:center;gap:8px;margin:0 0 4px;padding-bottom:4px;border-bottom:1px solid #CBD5E1;font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#0F172A;break-after:avoid;page-break-after:avoid;}
.pdf-eqx-gn{font-weight:500;letter-spacing:0;color:#64748B;}
.pdf-eqx-dot{width:6px;height:6px;flex:none;border-radius:999px;background:#94A3B8;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-eqx-ul{list-style:none;margin:0;padding:0;columns:2;column-gap:22px;}
.pdf-eqx-li{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:3.5px 0;border-bottom:1px solid #EEF2F6;break-inside:avoid;page-break-inside:avoid;font-size:10.5px;line-height:1.3;color:#0F172A;}
.pdf-eqx-nm{min-width:0;overflow-wrap:anywhere;}
.pdf-eqx-li .pdf-eqx-code{padding-top:2px;}
.pdf-eqx-miss{margin:12px 0 0;padding:8px 10px;border-radius:6px;background:#F1F5F9;font-size:10px;line-height:1.5;color:#475569;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-eqx-miss .pdf-eqx-lab,.pdf-eqx-oth .pdf-eqx-lab{display:inline;margin:0 8px 0 0;font-size:9px;color:#0F172A;}
.pdf-eqx-oth{margin:6px 0 0;padding:0 2px;font-size:9.5px;line-height:1.6;color:#64748B;}
.pdf-eqx-oth .pdf-eqx-code{margin-left:4px;font-size:8.5px;}
.pdf-eqx-oi{color:#64748B;}
.pdf-eqx-more{color:#64748B;}
@media screen and (max-width: 520px){
  .pdf-eqx-code{display:none;}
  .pdf-eqx-sig{grid-template-columns:minmax(0,1fr);}
  .pdf-eqx-ul{columns:1;}
  .pdf-eqx-li{font-size:13px;padding:6px 0;}
  .pdf-eqx-sr b{font-size:14px;}
}
`;
