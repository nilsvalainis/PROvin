/**
 * OEM build sheet rindas formātā «Kategorija. Vērtība (saīsinājumi)» (Toyota / Lexus, OneAuto OE Build Sheet) -
 * tīrs, saprotams nosaukums klienta PDF (03.12, Nils par Lexus LM: «ļoti izkropļoti tie aprīkojuma ieraksti»).
 *
 * Piemēri:
 * - «Sun roof & moon roof. Fix pano nml e shd» -> «Panoramic roof with power shade»;
 * - «Seat heater. D&p & rr1(w/ a/r&o/m)» -> «Heated seats (front + 2nd row)»;
 * - «Head up display. Without» -> negatīvs (nekad nav aprīkojums);
 * - «Front seat. D&p» -> tehnisks (vērtība nedod jēgu).
 *
 * Princips: deterministiska vārdnīca pa kategorijām + saīsinājumu tabula; nekad neizdomā aprīkojumu -
 * ja vērtība nav saprotama, paliek tikai kategorija (vai rinda aiziet «Citi kodi»).
 * Adminā oriģinālais teksts paliek nemainīts - tīrītais nosaukums ir tikai PDF / klienta skatā.
 * Valoda: angliski (Nils atļāva aprīkojumu angliski; pārējo zīmolu apraksti arī paliek oriģinālā).
 *
 * Formāti:
 * - «Kategorija. Vērtība» (Toyota OE build sheet, kods 7 cipari «0069024»);
 * - «Vērtība kategorija» (cits Lexus / Toyota avots, piem. «With (all range acc) cruise control») - tikai Toyota/Lexus;
 *   priekšā mēdz būt pielipis pseido kods («dnrvmnh41 Day & night (auto) inside rear view mirror»).
 */

import type { EquipmentFeatureId, EquipmentGroupId } from "@/lib/pdf-equipment-groups";

type Group = Exclude<EquipmentGroupId, "other">;

export type BuildSheetEquipment = {
  /** Tīrs nosaukums klientam. */
  label: string;
  /** «Without / W/o / None» - nav aprīkojums. */
  negative?: boolean;
  /** Tehniska / ražošanas rinda vai vērtība bez jēgas - tikai «Citi kodi». */
  tech?: boolean;
  /** Svarīgā opcija (undefined - nosaka pēc nosaukuma; null - nav). */
  feature?: EquipmentFeatureId | null;
  group?: Group;
  /** Kategorija atrasta vārdnīcā (citādi - vispārīga tīrīšana). */
  known: boolean;
};

/* -------------------------------------------------------------------------- */
/* Saīsinājumi                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Biežie Toyota / Lexus build sheet saīsinājumi (no 148 Lexus LM rindām un citiem Toyota / Lexus pasūtījumiem).
 * Izmanto gan vārdnīcas noteikumos, gan vispārīgajā tīrīšanā (vienā vārdā).
 */
export const BUILD_SHEET_ABBREVIATIONS: Record<string, string> = {
  "d&p": "driver and passenger",
  "d+p": "driver and passenger",
  rr1: "2nd row",
  rr2: "3rd row",
  fr: "front",
  rr: "rear",
  psd: "power sliding doors",
  pbd: "power tailgate",
  acc: "adaptive cruise control",
  ahs: "adaptive high-beam system",
  ahb: "automatic high beam",
  lta: "lane tracing assist",
  lda: "lane departure alert",
  pksb: "parking support brake",
  pcs: "pre-collision system",
  dmc: "driver monitor camera",
  bsm: "blind spot monitor",
  lca: "lane change assist",
  sea: "safe exit assist",
  rcta: "rear cross traffic alert",
  fcta: "front cross traffic alert",
  pvm: "panoramic view monitor (360° camera)",
  emv: "multimedia display",
  hud: "head-up display",
  avs: "adaptive variable suspension",
  vsc: "vehicle stability control",
  hac: "hill-start assist",
  edss: "emergency driving stop system",
  shd: "shade",
  pano: "panoramic",
  nml: "normal",
  imb: "immobiliser",
  alm: "alarm",
  sirn: "siren",
  ec: "auto-dimming",
  pwr: "power",
  htr: "heater",
  "a/c": "air conditioning",
  ac: "air conditioning",
  ev: "EV",
  hv: "hybrid",
};

const ACRONYMS = [
  "LED",
  "USB",
  "HDMI",
  "DAB",
  "ABS",
  "SRS",
  "EV",
  "ACC",
  "AHS",
  "LTA",
  "BSM",
  "PKSB",
  "PCS",
  "HUD",
  "VSC",
  "HAC",
  "GPS",
  "AUX",
  "UV",
  "TFT",
  "AWD",
  "ISOFIX",
  "FM",
  "AM",
];

/** «emv and navigation system» -> «EMV and navigation system»; pirmais burts lielais. */
function sentence(s: string): string {
  let t = s.replace(/\s+/g, " ").trim();
  for (const a of ACRONYMS) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${a}(?![\\p{L}\\p{N}])`, "giu"), a);
  return t ? t[0]!.toUpperCase() + t.slice(1) : t;
}

/* -------------------------------------------------------------------------- */
/* Parsēšana                                                                   */
/* -------------------------------------------------------------------------- */

/** Vērtība «Without / W/o / None / Not equipped / Without (…)» - nav aprīkots. */
export const BUILD_SHEET_NEGATIVE_VALUE_RE =
  /^(?:without|w\/o|w\/out|none|nil|no|not (?:equipped|fitted|installed|available|applicable))(?=$|[\s(),;.:])/i;

/** Kategorijas atslēga: mazie burti, bez iekavām, viena atstarpe. */
export function buildSheetCategoryKey(category: string): string {
  return category
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type V = { raw: string; l: string };
type RuleOut = string | null | Omit<Partial<BuildSheetEquipment>, "known">;
type Rule = {
  tech?: true;
  g?: Group;
  f?: EquipmentFeatureId | null;
  /** Nosaukums: fiksēts teksts vai funkcija no vērtības (null - vērtība nav saprotama -> tehnisks). */
  label?: string | ((v: V) => RuleOut);
};

const has = (v: V, re: RegExp) => re.test(v.l);

/** «D&p & rr1», «(d,p+rr1)» -> «front + 2nd row» / «front». */
function seatRows(v: V): string {
  const rows: string[] = [];
  if (/d&p|d\+p|\bd\s*,\s*p\b|\bfr\b|\bfront\b|\bd\d?\b|\bp\d?\b/.test(v.l)) rows.push("front");
  if (/rr1|2nd/.test(v.l)) rows.push("2nd row");
  if (/rr2|3rd/.test(v.l)) rows.push("3rd row");
  return rows.length ? rows.join(" + ") : "";
}

function withRows(base: string, v: V): string {
  const r = seatRows(v);
  return r ? `${base} (${r})` : base;
}

/** «Package option 1. Dark interior package» -> «Dark interior package»; sakabes pakete - svarīga opcija. */
function packageOption(v: V): RuleOut {
  if (has(v, /tow/)) return { label: "Towing package", feature: "tow", group: "drive" };
  return /[aeiou]/.test(v.l) && v.l.length >= 6 ? sentence(v.raw) : null;
}

/** Vienkārša «With» / «With (…)» vērtība - pietiek ar kategoriju. */
const isPlainWith = (v: V) => /^with(?:\s*\([^)]*\))?$/.test(v.l) || v.l === "";

const glass = (where: string) => (v: V): RuleOut => {
  const privacy = has(v, /privacy|gray|grey|dark/);
  if (has(v, /acoustic/)) return privacy ? `Acoustic privacy glass (${where})` : `Acoustic glass (${where})`;
  if (privacy) return `Privacy glass (${where})`;
  return null;
};

/**
 * Kategoriju vārdnīca (atslēga - `buildSheetCategoryKey`). `tech` - vienmēr «Citi kodi».
 * Kategorijas, kuru nav šeit, tīra vispārīgi (`genericBuildSheetEquipment`).
 */
const RULES: Record<string, Rule> = {
  // ---- Tehniskās / ražošanas ----
  "model name mark": { tech: true },
  "transmission mark": { tech: true },
  "regulation compliancy": { tech: true },
  "japan regulation conformity": { tech: true },
  "exhaust emission control": { tech: true },
  "owner's manual": { tech: true },
  "final destination": { tech: true },
  "destination package": { tech: true },
  "malta spec": { tech: true },
  "over run & speed limit": { tech: true },
  "speed warning": { tech: true },
  "deck hook": { tech: true },
  "accelerator pedal": { tech: true },
  "front performance rod": { tech: true },
  "rear performance rod": { tech: true },
  "front performance": { tech: true },
  "instrument panel": { tech: true },
  "windshield moulding": { tech: true },
  "wheel cap": { tech: true },
  "front headrests": { tech: true },
  "front seat belt": { tech: true },
  "rear no 1 seat belt": { tech: true },
  "rear no 2 seat belt": { tech: true },
  "seat belt reminder": { tech: true },
  "seat belt warning": { tech: true },
  "adjustable seat belt anchor": { tech: true },
  "front turn signal lamp": { tech: true },
  "rear combination lamp": { tech: true },
  "high mount stop lamp": { tech: true },
  "rear fog lamp": { tech: true },
  "door courtesy lamp": { tech: true },
  "luggage room lamp": { tech: true },
  "glove box lamp": { tech: true },
  "glove box": { tech: true },
  "front personal lamp": { tech: true },
  "illuminated entry system": { tech: true },
  tachometer: { tech: true },
  jack: { tech: true },
  stabilizer: { tech: true },
  "fr & rr stabilizer": { tech: true },
  engine: { tech: true },
  "radiator grille": { tech: true },
  "radiator lower grille": { tech: true },
  "door outside handle": { tech: true },
  "door inside handle": { tech: true },
  "door inner garnish": { tech: true },
  "door belt moulding": { tech: true },
  "door window frame": { tech: true },
  "door trim": { tech: true },
  "door trim ornament": { tech: true },
  "door arm rest": { tech: true },
  "roof drip moulding": { tech: true },
  "rear bumper": { tech: true },
  bumper: { tech: true },
  steering: { tech: true },
  "brake m/cylind & booster": { tech: true },
  "vehicle approach notice": { tech: true },
  "door lock": { tech: true },
  "key plate": { tech: true },
  "power supply": { tech: true },
  "eco package": { tech: true },
  "foot rest": { tech: true },
  "front seat": { tech: true, label: (v) => (has(v, /sport/) ? "Sport front seats" : null) },
  "front arm rest": { tech: true },
  "front differential": { tech: true },
  "front suspension": { tech: true },
  "front wheel brake": { tech: true },
  "fender liner": { tech: true },
  "mud guards": { tech: true },
  "washer fluid": { tech: true },
  "tire brand": { tech: true },
  "tyre press caution label": { tech: true },
  "luggage tray": { tech: true },
  "cup holder": { tech: true },
  ashtray: { tech: true },
  "assist grip": { tech: true },
  "exhaust tail pipe": { tech: true },
  "trunk & deck carpet & mat": { tech: true },
  "floor mat": { tech: true },
  "floor board": { tech: true },
  "paint protection wax/film": { tech: true },
  "anti-chipping paint": { tech: true },
  "optional color": { tech: true },
  "anti-corosion measures": { tech: true },
  "anti-corrosion measures": { tech: true },
  "grade package": { tech: true },
  "rough road package": { tech: true },
  "special utility package": { tech: true },
  "package option 2": { tech: true },
  "instrument finish panel": { tech: true, label: (v) => (has(v, /wood/) ? "Wood-look interior trim" : null) },
  "light control system": { tech: true, label: (v) => (has(v, /follow me home/) ? "Follow-me-home lights" : null) },
  "intermittent wiper": { tech: true },
  "rear window wiper": { tech: true },
  "kick down switch system": { tech: true },
  "twin trip meter": { tech: true },
  clock: { tech: true },
  "seat side shield": { tech: true },
  "electric twin trip meter": { tech: true },
  "package tray trim & tonneau cover": { g: "comfort", label: "Luggage cover" },
  "footrest type": { tech: true },
  "emv remote controller": { tech: true, label: (v) => (has(v, /touch ?pad/) ? "Touchpad multimedia controller" : null) },

  // ---- Drošība un asistenti ----
  "back monitor": {
    g: "safety",
    label: (v) => {
      if (has(v, /\bpvm\b|panoram/)) return { label: "Panoramic view monitor (360° camera)", feature: "camera360" };
      if (has(v, /camera|guide|with/)) return { label: has(v, /guide/) ? "Rear view camera with guide lines" : "Rear view camera", feature: "camera" };
      return null;
    },
  },
  "panoramic view monitor": { g: "safety", f: "camera360", label: "Panoramic view monitor (360° camera)" },
  "cruise control": {
    g: "safety",
    label: (v) =>
      has(v, /\bacc\b|adaptive|radar|full speed|all range/)
        ? { label: has(v, /full speed|all range/) ? "Adaptive cruise control (full speed range)" : "Adaptive cruise control", feature: "cruise" }
        : { label: "Cruise control", feature: "cruiseBasic" },
  },
  "lane keeping system": {
    g: "safety",
    f: null,
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /\blta\b/)) parts.push("Lane tracing assist (LTA)");
      if (has(v, /\blda\b/)) parts.push("Lane departure alert (LDA)");
      if (!parts.length) parts.push("Lane keeping assist");
      return has(v, /edss/) ? `${parts.join(", ")} with emergency driving stop system` : parts.join(", ");
    },
  },
  "rear & rear side monitor": {
    g: "safety",
    f: null,
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /bsm/)) parts.push("Blind spot monitor");
      if (has(v, /\blca\b/)) parts.push("lane change assist");
      if (has(v, /rcta/)) parts.push("rear cross traffic alert");
      if (has(v, /\bsea\b/)) parts.push("safe exit assist");
      return parts.length ? sentence(parts.join(", ")) : "Blind spot monitor";
    },
  },
  "blind spot monitor": { g: "safety", f: null, label: "Blind spot monitor" },
  "fcta/b": { g: "safety", label: (v) => (has(v, /fctb|\/b|brake/) ? "Front cross traffic alert with brake" : "Front cross traffic alert") },
  "pre-crash system": { g: "safety", label: (v) => (has(v, /dmc/) ? "Pre-collision system with driver monitor camera" : "Pre-collision system") },
  "parking support alt/brake": {
    g: "safety",
    f: "parking",
    label: (v) => (has(v, /fr\d|front/) ? "Parking sensors front and rear with parking support brake" : "Parking support brake"),
  },
  "clearance & back sonar": { g: "safety", f: "parking", label: (v) => (has(v, /fr|front/) ? "Parking sensors front and rear" : "Parking sensors") },
  "intelligent parking assist": {
    g: "safety",
    f: "parking",
    label: (v) => (has(v, /remote/) ? "Automatic parking assist (remote)" : "Automatic parking assist"),
  },
  "traffic sign recognition": { g: "safety", label: "Traffic sign recognition" },
  "camera washer": { g: "safety", label: "Camera washer" },
  "headlamps": {
    g: "safety",
    f: null,
    label: (v) => {
      if (has(v, /matrix|adaptive|ahs/)) return { label: "Adaptive LED headlights", feature: "lights" };
      if (has(v, /led/)) return "LED headlights";
      return null;
    },
  },
  "headlamp levelling": {
    g: "safety",
    label: (v) => {
      if (has(v, /ahs/)) return "Adaptive high-beam system (AHS), automatic headlight levelling";
      if (has(v, /auto/)) return "Automatic headlight levelling";
      return null;
    },
  },
  "headlamp cleaner": { g: "safety", label: "Headlight washers" },
  "front fog lamps": { g: "safety", label: (v) => (has(v, /led/) ? "LED front fog lights" : "Front fog lights") },
  "cornering lamp": { g: "safety", label: "Cornering lights" },
  "daytime running light system": { g: "safety", label: (v) => (has(v, /led/) ? "LED daytime running lights" : "Daytime running lights") },
  "emergency brake lights": { g: "safety", label: "Emergency brake signal" },
  "anti-theft system": {
    g: "safety",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /alm|alarm|siren|sirn/)) parts.push("Alarm");
      if (has(v, /sirn|siren/)) parts.push("siren");
      if (has(v, /\bint\b|shinnyu|intrusion/)) parts.push("interior sensor");
      if (has(v, /tili|keisha|tilt/)) parts.push("tilt sensor");
      if (has(v, /glass/)) parts.push("glass break sensor");
      if (has(v, /imb/)) parts.push(parts.length ? "immobiliser" : "Immobiliser");
      return parts.length ? parts.join(", ") : "Anti-theft system";
    },
  },
  "srs airbag": {
    g: "safety",
    label: (v) => {
      const parts = ["front"];
      if (has(v, /side/)) parts.push("side");
      if (has(v, /csa|curtain/)) parts.push("curtain");
      if (has(v, /knee/)) parts.push("knee");
      return `Airbags: ${parts.join(", ")}`;
    },
  },
  "airbag system": {
    g: "safety",
    label: (v) => {
      const parts = ["front"];
      if (has(v, /side/)) parts.push("side");
      if (has(v, /csa|curtain/)) parts.push("curtain");
      if (has(v, /knee/)) parts.push("knee");
      return `Airbags: ${parts.join(", ")}`;
    },
  },
  "air bag manual on-off sw": { g: "safety", label: "Passenger airbag deactivation switch" },
  "child restraint system": { g: "safety", label: "ISOFIX child seat anchors" },
  "tyre inflation pressure warning": { g: "safety", label: "Tyre pressure monitoring" },
  "tire pressure warning": { g: "safety", label: "Tyre pressure monitoring" },
  "hill assist control": { g: "safety", label: "Hill-start assist" },
  vsc: { g: "safety", label: "Vehicle stability control (VSC)" },
  abs: { g: "safety", label: (v) => (has(v, /brake assist/) ? "ABS with brake assist" : "ABS") },
  "active safety package": { g: "safety", label: "Active safety package" },
  "data communication module": {
    g: "media",
    label: (v) => (has(v, /e-?call/) ? "eCall emergency call" : has(v, /telematic/) ? "Connected services (telematics)" : null),
  },

  // ---- Komforts un salons ----
  "sun roof & moon roof": {
    g: "comfort",
    label: (v) => {
      if (has(v, /pano/)) {
        const fixed = "Panoramic glass roof";
        return { label: has(v, /shd|shade/) ? `${fixed} with ${has(v, /\be\b|elec|pwr|power/) ? "power " : ""}shade` : fixed, feature: "roof" };
      }
      if (has(v, /tilt|slide|moon|sun/)) return { label: "Sunroof (tilt and slide)", feature: "roof" };
      return { label: "Sunroof", feature: "roof" };
    },
  },
  "auto & easy closer door": {
    g: "comfort",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /psd/)) parts.push("power sliding doors");
      if (has(v, /pbd/)) parts.push("power tailgate");
      if (has(v, /closer/)) parts.push("soft-close doors");
      if (!parts.length) return null;
      return { label: sentence(parts.join(", ")), feature: has(v, /psd/) ? "powerDoors" : null };
    },
  },
  "power back door": { g: "comfort", label: "Power tailgate" },
  "power sliding door": { g: "comfort", f: "powerDoors", label: "Power sliding doors" },
  "seat heater": { g: "comfort", f: "seatHeat", label: (v) => withRows("Heated seats", v) },
  "seat airconditioner": { g: "comfort", f: "seatsPremium", label: (v) => withRows("Ventilated seats", v) },
  "seat ventilation": { g: "comfort", f: "seatsPremium", label: (v) => withRows("Ventilated seats", v) },
  "seat lumbar support": { g: "comfort", label: (v) => (has(v, /air/) ? withRows("Power lumbar support", v) : withRows("Lumbar support", v)) },
  "seat material": {
    g: "comfort",
    label: (v) => {
      if (has(v, /leather/) && !has(v, /synthetic/)) return { label: "Leather upholstery", feature: "leather" };
      if (has(v, /synthetic|leatherette/)) return "Synthetic leather upholstery";
      if (has(v, /fabric|cloth/)) return "Fabric upholstery";
      return null;
    },
  },
  "front air conditioner": {
    g: "comfort",
    f: "climate",
    label: (v) => (has(v, /auto/) ? "Automatic climate control" : "Air conditioning"),
  },
  "a/c": {
    g: "comfort",
    f: "climate",
    label: (v) => {
      if (has(v, /dual|2 ?zone|two/)) return "Automatic climate control, dual-zone";
      if (has(v, /tri|3 ?zone/)) return "Automatic climate control, 3-zone";
      if (has(v, /auto/)) return "Automatic climate control";
      return { label: "Air conditioning", feature: null };
    },
  },
  "rear air conditioner": { g: "comfort", label: "Rear air conditioning" },
  "remote service package": { g: "comfort", label: (v) => (has(v, /air ?con/) ? "Remote air conditioning (app)" : "Remote services (app)") },
  "minus ion generator": { g: "comfort", label: (v) => (has(v, /nanoe ?x/) ? "Nanoe X air purifier" : has(v, /nanoe/) ? "Nanoe air purifier" : "Air ioniser") },
  "clean air filter": { g: "comfort", label: (v) => (has(v, /deodor/) ? "Pollen filter with deodoriser" : "Pollen filter") },
  "steering column": {
    g: "comfort",
    label: (v) => (has(v, /pwr|power|elec/) ? "Power-adjustable steering column" : has(v, /tilt|telesc/) ? "Adjustable steering column (tilt and reach)" : null),
  },
  "steering wheel": {
    g: "comfort",
    label: (v) => {
      const heated = has(v, /heat/);
      const leather = has(v, /leather/);
      if (heated) return leather ? "Heated leather steering wheel" : "Heated steering wheel";
      return leather ? "Leather steering wheel" : null;
    },
  },
  "steering wheel switches": {
    g: "media",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /audio/)) parts.push("audio");
      if (has(v, /tel/)) parts.push("phone");
      if (has(v, /voice/)) parts.push("voice");
      return parts.length ? `Steering wheel controls (${parts.join(", ")})` : "Steering wheel controls";
    },
  },
  "inside rear view mirror": {
    g: "comfort",
    label: (v) => (has(v, /\bec\b|auto|electrochrom|digital/) ? (has(v, /digital/) ? "Digital rear view mirror" : "Auto-dimming rear view mirror") : null),
  },
  "outside rear view mirror": {
    g: "comfort",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /pwr|power|elec/)) parts.push("power-adjustable");
      if (has(v, /heat/)) parts.push("heated");
      if (has(v, /fold|retract/)) parts.push("power-folding");
      return parts.length ? sentence(`${parts.join(", ")} door mirrors`) : null;
    },
  },
  "front side glass": { g: "comfort", label: glass("front side windows") },
  "rear side glass": { g: "comfort", label: glass("rear side windows") },
  "rear quarter glass": { g: "comfort", label: glass("rear side windows") },
  "front quarter glas": { g: "comfort", label: glass("front side windows") },
  "back glass": { g: "comfort", label: glass("rear window") },
  "rear glass": { g: "comfort", label: glass("rear windows") },
  "windshield glass": { g: "comfort", label: (v) => (has(v, /acoustic/) ? "Acoustic windscreen" : has(v, /heat/) ? "Heated windscreen" : null) },
  "windshield deicer": { g: "comfort", label: "Heated windscreen (wiper area)" },
  "windshield wiper control": { g: "comfort", label: (v) => (has(v, /rain/) ? "Rain-sensing wipers" : has(v, /spd|speed/) ? "Speed-sensitive wipers" : null) },
  "auto intermittent wiper": { g: "comfort", label: "Rain-sensing wipers" },
  "wireless door lock": {
    g: "comfort",
    label: (v) => (has(v, /smart/) && !has(v, /entry less|without/) ? { label: "Keyless entry (smart key)", feature: "keyless" } : "Remote central locking"),
  },
  "starting system": { g: "comfort", label: (v) => (has(v, /push/) ? "Push-button start" : null) },
  "digital key": { g: "comfort", label: "Digital key (smartphone)" },
  "room lamp": { g: "comfort", label: (v) => (has(v, /indirect|ambient|lounge/) ? "Ambient interior lighting" : null) },
  "accessory connector": {
    g: "comfort",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /12 ?v/)) parts.push("12 V");
      if (has(v, /220 ?v|230 ?v/)) parts.push(has(v, /1500 ?w/) ? "220 V (1500 W)" : "220 V");
      if (has(v, /usb/)) parts.push("USB");
      return parts.length ? `Power outlets: ${parts.join(", ")}` : null;
    },
  },
  "ac inverter output": { g: "comfort", label: (v) => (has(v, /1500/) ? "220 V power outlet (1500 W)" : "220 V power outlet") },
  "cold area package": { g: "comfort", label: "Cold climate package" },
  "additional heater": { g: "comfort", label: "Auxiliary heater" },
  "power windows": { g: "comfort", label: (v) => (has(v, /fr\s*&\s*rr|front.*rear|rr/) ? "Power windows front and rear" : "Power windows") },
  "sun visor": { g: "comfort", label: (v) => (has(v, /light/) ? "Illuminated vanity mirrors" : null) },
  "rear arm rest": { g: "comfort", label: (v) => (has(v, /cup/) ? "Rear armrest with cup holders" : "Rear armrest") },
  "luggage room separator": { g: "comfort", label: (v) => (has(v, /net/) ? "Cargo net" : "Cargo partition") },
  "package option 1": { g: "comfort", label: packageOption },
  "package option 3": { g: "comfort", label: packageOption },
  "base grade package": { tech: true },
  "towing package": { g: "drive", f: "tow", label: (v) => (/\d+\s*kg/.test(v.l) ? `Towing package (${v.l.match(/\d+\s*kg/)![0]!.replace(/\s+/, " ")})` : "Towing package") },

  // ---- Multimēdijs ----
  "emv and navigation system": {
    g: "media",
    label: (v) => {
      const inch = v.l.match(/(\d{1,2}(?:\.\d)?)\s*(?:inch|in\b|")/)?.[1];
      const navi = has(v, /navi/);
      const screen = inch ? `${inch}" multimedia display` : "Multimedia display";
      return { label: navi ? `${screen} with navigation` : screen, feature: navi ? "navigation" : null };
    },
  },
  audio: {
    g: "media",
    label: (v) => {
      const navi = has(v, /navi/);
      const premium = v.l.match(/mark ?levinson|jbl|pioneer/)?.[0];
      const parts: string[] = [];
      if (has(v, /\bda\b|dab/)) parts.push("DAB");
      if (has(v, /\bbt\b|bluetooth/)) parts.push("Bluetooth");
      if (has(v, /usb|ysb/)) parts.push("USB");
      const sp = [...v.l.matchAll(/(\d+)\s*sp\b/g)].reduce((n, m) => n + Number(m[1]), 0);
      if (sp > 0) parts.push(`${sp} speakers`);
      if (premium) return { label: `${sentence(premium.replace(/levinson/, "Levinson").replace(/^mark/, "Mark"))} premium audio`, feature: "audio" };
      const base = navi ? "Audio system with navigation" : "Audio system";
      return { label: parts.length ? `${base} (${parts.join(", ")})` : base, feature: navi ? "navigation" : null };
    },
  },
  "head up display": { g: "media", f: "hud", label: "Head-up display" },
  speedometer: {
    g: "media",
    label: (v) => {
      const inch = v.l.match(/(\d{1,2}(?:\.\d)?)\s*(?:tft|inch|")/)?.[1];
      return has(v, /tft|digital/) ? (inch ? `${inch}" digital instrument cluster` : "Digital instrument cluster") : null;
    },
  },
  "mike & mike amp": { g: "media", label: (v) => (has(v, /voice/) ? "Voice control" : null) },
  antenna: { g: "media", label: (v) => (has(v, /dab/) ? "DAB digital radio" : null) },
  "satellite radio": { g: "media", label: (v) => (has(v, /dab/) ? "DAB digital radio" : "Digital radio") },
  "car telephone": { g: "media", label: (v) => (has(v, /bluetooth|bt/) ? "Bluetooth phone and audio" : "Phone connectivity") },
  "audio jack": {
    g: "media",
    label: (v) => {
      const parts: string[] = [];
      if (has(v, /usb/)) parts.push("USB");
      if (has(v, /hdmi/)) parts.push("HDMI");
      if (has(v, /aux/)) parts.push("AUX");
      return parts.length ? `${parts.join(", ")} ports` : null;
    },
  },
  "wireless charger": { g: "media", label: "Wireless phone charger" },
  "rear seat entertainment": { g: "media", label: "Rear seat entertainment" },

  // ---- Dzinējs, šasija un virsbūve ----
  "avs": { g: "drive", f: null, label: "Adaptive variable suspension (AVS)" },
  "integrated sport driving": { g: "drive", label: "Drive mode select" },
  "shift switch": { g: "drive", label: (v) => (has(v, /paddle/) ? "Paddle shifters" : null) },
  "ev mode": { g: "drive", label: "EV mode" },
  "tire & disc wheel": {
    g: "drive",
    label: (v) => {
      const m = v.l.match(/(\d{3})\/(\d{2})\s*r\s*(\d{2})/);
      const alloy = has(v, /alloy|alm|alum/);
      const forged = has(v, /forge/);
      if (!m) return alloy ? { label: "Alloy wheels", feature: "alloys" } : null;
      const size = `${m[1]}/${m[2]} R${m[3]}`;
      if (!alloy) return `${m[3]}" wheels (${size})`;
      return { label: `${m[3]}" ${forged ? "forged " : ""}alloy wheels (${size})`, feature: "alloys" };
    },
  },
  "spare tyre": { g: "drive", label: (v) => (has(v, /temp|space|compact/) ? "Temporary spare wheel" : has(v, /full|std/) ? "Full-size spare wheel" : null) },
  "roof rails": { g: "drive", label: "Roof rails" },
  "rear spoiler": { tech: true },
  "parking brake": { g: "drive", label: (v) => (has(v, /epb|elec/) ? (has(v, /hold/) ? "Electric parking brake with brake hold" : "Electric parking brake") : null) },
  "shift lever & knob": { tech: true },
};

/** Atslēgas garuma secībā (garākā pirmā) - formātam «vērtība kategorija». */
const SUFFIX_KEYS = Object.keys(RULES)
  .filter((k) => k.length >= 3)
  .sort((a, b) => b.length - a.length);

/** «dnrvmnh41 Day & night…» - pielipis pseido kods (tikai, ja rindai nav koda). */
const PSEUDO_CODE_PREFIX_RE = /^[a-z][a-z0-9]{3,11}\d{2}\s+(?=\S)/;

/** «Kategorija. Vērtība» -> daļas (null - nav šī formāta). */
export function splitBuildSheetText(desc: string): { category: string; value: string } | null {
  const m = (desc ?? "").trim().match(/^([A-Za-z][^.]{1,60}?)\.\s+(\S.*)$/);
  if (!m) return null;
  return { category: m[1]!.trim(), value: m[2]!.trim() };
}

function applyRule(rule: Rule, category: string, value: string): Omit<BuildSheetEquipment, "known"> {
  const v: V = { raw: value, l: value.toLowerCase() };
  if (BUILD_SHEET_NEGATIVE_VALUE_RE.test(v.l)) return { label: sentence(category), negative: true };
  let out: RuleOut;
  if (typeof rule.label === "function") out = rule.label(v);
  else if (typeof rule.label === "string") out = rule.label;
  else if (rule.tech) out = null;
  else out = genericLabel(category, value);
  if (out == null) return { label: genericLabel(category, value) ?? sentence(category), tech: true };
  const o = typeof out === "string" ? { label: out } : out;
  const label = o.label ?? sentence(category);
  // Noteikumā nosaukums var dot jēgu arī tehniskai kategorijai (piem. «Sport front seats»).
  const tech = o.tech ?? (rule.tech && typeof rule.label === "function" ? false : rule.tech);
  if (tech) return { label, tech: true };
  return {
    label,
    group: o.group ?? rule.g,
    feature: o.feature !== undefined ? o.feature : rule.f !== undefined ? rule.f : null,
  };
}

/** Īsiem, viennozīmīgiem vārdiem (bez «nml», «shd» u.c.) vērtību pievieno; citādi - tikai kategorija. */
function readableValue(value: string): string | null {
  let t = value.trim().replace(/^with\s+/i, "");
  if (!t || /^with$/i.test(t)) return null;
  t = t.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (!t) return null;
  const words = t.split(/[\s,]+/).filter(Boolean);
  if (words.length > 5) return null;
  const ok = words.every((w) => /^[a-z]{3,}$/i.test(w) && /[aeiouy]/i.test(w) && !BUILD_SHEET_ABBREVIATIONS[w.toLowerCase()]);
  return ok ? t.toLowerCase() : null;
}

function genericLabel(category: string, value: string): string | null {
  const cat = sentence(category.replace(/\s*\((?:n0|no)\s*\d+\)\s*/i, " "));
  const v = (value ?? "").trim();
  if (!v || isPlainWith({ raw: v, l: v.toLowerCase() })) return cat;
  const r = readableValue(v);
  if (!r) return null;
  return /^with\s/i.test(v) ? `${cat} with ${r}` : `${cat} (${r})`;
}

/**
 * Viena rinda -> tīrs nosaukums. `toyota` - Toyota / Lexus (vai 7 ciparu OE kods): ieslēdz arī vispārīgo tīrīšanu
 * un formātu «vērtība kategorija». Citiem zīmoliem tikai vārdnīcā zināmās kategorijas formātā «Kategorija. Vērtība».
 * Atgriež null, ja rinda nav build sheet formātā.
 */
export function cleanBuildSheetEquipment(description: string, opts: { toyota: boolean; hasCode?: boolean }): BuildSheetEquipment | null {
  let desc = (description ?? "").replace(/\s+/g, " ").trim();
  if (!desc) return null;
  if (opts.toyota && !opts.hasCode) desc = desc.replace(PSEUDO_CODE_PREFIX_RE, "");
  const dot = splitBuildSheetText(desc);
  if (dot) {
    const rule = RULES[buildSheetCategoryKey(dot.category)];
    if (rule) return { ...applyRule(rule, dot.category, dot.value), known: true };
  }
  if (opts.toyota) {
    // «With (all range acc) cruise control» - kategorija beigās (arī «Ethanol min. fill washer fluid»).
    const lower = desc.toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim();
    for (const key of SUFFIX_KEYS) {
      if (!lower.endsWith(key)) continue;
      const before = lower.slice(0, lower.length - key.length);
      if (before && !/[\s(]$/.test(before)) continue;
      const value = desc.slice(0, before.length).trim();
      return { ...applyRule(RULES[key]!, key, value), known: true };
    }
  }
  if (!dot) return null;
  const negative = BUILD_SHEET_NEGATIVE_VALUE_RE.test(dot.value);
  // Citiem zīmoliem tikai negatīvo atpazīšana («X. Without»), nosaukums paliek oriģinālā.
  if (!opts.toyota) return negative ? { label: desc, negative: true, known: false } : null;
  if (negative) return { label: sentence(dot.category), negative: true, known: false };
  const label = genericLabel(dot.category, dot.value);
  if (label) return { label, known: false };
  return { label: sentence(dot.category), known: false, ...(isTechCategory(dot.category) ? { tech: true } : {}) };
}

/** Vispārīgi tehniskās kategorijas (nezināmām rindām). */
function isTechCategory(category: string): boolean {
  return /\b(?:mark|label|plate|spec|regulation|destination|conformity|moulding|garnish|bracket|brace|rod|grille|bumper|liner|fluid|manual)\b/i.test(category);
}
