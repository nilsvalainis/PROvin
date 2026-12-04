/**
 * Deterministiska ziemas sāls / rūsas ekspozīcija ✨ promptam.
 * Aģentam nav jāmin, vai Q7 pēc 10 gadiem Latvijā jāskata arkas —
 * to aprēķina kods. Neizdomā, ka rūsa jau ir.
 */
import { carinfoMarketIsNotSweden } from "@/lib/vin-sources/carinfo-market";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  CSDD_MILEAGE_COUNTRY_LV,
  emptyCsddFields,
  vinRegistryBlockHasContent,
  vinRegistryIncidentRowHasData,
  vinRegistryMileageRowHasData,
  vinRegistryTimelineRowHasData,
  type CsddFormFields,
  type VinRegistryBlockState,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";

const MS_DAY = 86_400_000;
const MS_YEAR = 365.25 * MS_DAY;

type RustBeltSpec = {
  name: string;
  re: RegExp;
  registryKeys?: Array<keyof WorkspaceSourceBlocks>;
};

/** Ziemas sāls / rūsas josla - tikai valstis, kas datos fiksētas. */
const RUST_BELT: RustBeltSpec[] = [
  { name: "Latvija", re: /latvij|\blatvia\b/i },
  { name: "Lietuva", re: /lietuv|lithuania/i },
  { name: "Igaunija", re: /igaun|estonia/i, registryKeys: ["mnt_ee", "lkf_ee"] },
  { name: "Zviedrija", re: /zviedrij|sweden|\bsverige\b/i, registryKeys: ["carinfo"] },
  // 04.12 (A11): finnik.nl ir NĪDERLANDES reģistrs, ne Somijas - agrāk tas «pierādīja» Somiju («Kur avots dabūja Somiju?!»).
  { name: "Somija", re: /somij|finland|\bsuomi\b/i, registryKeys: ["traficom_fi"] },
  { name: "Norvēģija", re: /norvēģ|norveg|norway|\bnorge\b/i },
  { name: "Dānija", re: /dānij|danij|denmark|danmark/i, registryKeys: ["tjekbil"] },
  { name: "Austrija", re: /austri|austria|österreich|osterreich/i },
  { name: "Polija", re: /polij|poland|\bpolska\b/i },
];

/** Vācija nav visa rūsas josla - tikai lejasdaļa / Alpi un bijusī DDR. */
const SOUTH_GERMANY_RE =
  /bayern|bavaria|baden[- ]?w[uü]rtt|württemberg|wurttemberg|münchen|muenchen|munich|stuttgart|alpen|alpine|\balps\b|vācijas lejas|lejasdaļ/i;
const EAST_GERMANY_RE =
  /ostdeutschland|ost[- ]deutschland|\bddr\b|sachsen-anhalt|\bsachsen\b|thüringen|thuringen|brandenburg|mecklenburg|leipzig|dresden|drezden|magdeburg|erfurt|rostock|chemnitz|austrumvācij|neue bundesl/i;

const ITALY_RE = /itālij|italij|\bitaly\b|\bitalia\b/i;
const FRANCE_RE = /francij|\bfrance\b|frankreich/i;

const YEARS_IN_REGION_TEXT_RE =
  /(\d{1,2})\s*gad(?:us|i|u)\s+(?:Latvij|Lietuv|Igaun|Zviedrij|Somij|Norvēģ|Dānij|Austrij|Polij)/i;
const REGION_YEARS_FLIP_RE =
  /(?:Latvij|Lietuv|Igaun|Zviedrij|Somij|Norvēģ|Dānij|Austrij|Polij)[āaēe].{0,24}(\d{1,2})\s*gad/i;

/**
 * SUV / krosovers / universālis — arkām un sliekšņiem sāls sasniedz ātrāk.
 * Q7, X5, Touareg u.c. kā modeļa kodi, ne tikai vārds „SUV”.
 */
const SUV_CROSSOVER_WAGON_RE =
  /\b(?:Q[3578]|SQ[578]|X[1-7]|GLA|GLB|GLC|GLE|GLS|GLK|ML\s*\d|TOUAREG|TIGUAN|ATLAS|CAYENNE|MACAN|XC(?:40|60|70|90)|DISCOVERY|EVOQUE|DEFENDER|KODIAQ|KAROQ|ATECA|TARRACO|OUTLANDER|PAJERO|LAND\s*CRUISER|PRADO|CR-?V|RAV4|HIGHLANDER|TUCSON|SANTA\s*FE|SORENTO|SPORTAGE|FORESTER|OUTBACK|CX-[579]|QASHQAI|X-?TRAIL|KUGA|EQUINOX|COMPASS|CHEROKEE|WRANGLER|SUV|APVIDUS|KROSOVER|CROSSOVER|UNIVERS[AĀ]L|AVANT|VARIANT|TOURING|ALLROAD|ALLTRACK)\b/i;

export const WINTER_SALT_CORE_SPOTS_LV = [
  "riteņu arkas (arī zem plastmasas oderēm)",
  "sliekšņu apakšējās malas, kur lido akmeņi no riteņiem",
  "apakšdaļa un sliekšņu iekšpuse",
] as const;

export const WINTER_SALT_STEEL_TAILGATE_SPOT_LV =
  "bagāžnieka vāka mala ap numura zīmes apgaismojumu";

/** @deprecated Core spots only — tailgate is not universal. Use winterSaltTypicalSpots(). */
export const WINTER_SALT_TYPICAL_SPOTS_LV = WINTER_SALT_CORE_SPOTS_LV;

/** Tērauda vāks = klasiskā rūsa pie numura zīmes. Cits materiāls = šablonu neraksta. */
export type TailgateRustMaterial = "steel" | "non_steel" | "unknown";

const EXPLICIT_NON_STEEL_TAILGATE_RE =
  /(?:plastmasas?|stiklašķiedr\w*|kompozīt\w*|termoplast\w*|\bSMC\b|alumīnij\w*)\s+bagāžniek|bagāžniek\w{0,12}\s+(?:ir\s+)?(?:no\s+)?(?:plastmas|stiklašķiedr|kompozīt|termoplast|alumīnij)/i;

const EXPLICIT_STEEL_TAILGATE_RE =
  /tērauda\s+bagāžniek|bagāžniek\w{0,12}\s+(?:ir\s+)?(?:no\s+)?tēraud/i;

/** Plastmasa, stiklašķiedra, SMC, termoplasts, kompozīts, alumīnija vāks. */
const NON_STEEL_TAILGATE_MODEL_RE =
  /\b(?:CORVETTE|LOTUS|TVR|CATERHAM|WESTFIELD|DONKERVOORT|GINETTA|NOBLE|MARCOS|ALFA\s*4C|SMART\s*(?:FORTWO|FORFOUR|EQ)|BMW\s*I3|SATURN|RENAULT\s*ESPACE|CITRO[EĒ]N\s*C4\s*(?:PICASSO|GRAND|SPACETOURER)|GRAND\s+C4(?:\s+PICASSO)?|PEUGEOT\s*(?:3008|5008|807)|CITRO[EĒ]N\s*C8|FIAT\s*MULTIPLA|FORD\s*(?:ESCAPE|EDGE|EXPLORER|ECOSPORT|BRONCO\s*SPORT)|LINCOLN\s*(?:MKC|NAUTILUS|AVIATOR)|CHEVROLET\s*(?:EQUINOX|TRAVERSE|BLAZER)|GMC\s*(?:TERRAIN|ACADIA)|TESLA|IONIQ\s*[56]|KIA\s*EV[69]|HYUNDAI\s*IONIQ)\b/i;

/** Klasiskā tērauda vāka rūsa pie numura zīmes gaismām - tikai šīm saimēm. */
const STEEL_TAILGATE_RUST_CLASSIC_RE =
  /\b(?:GOLF|PASSAT|OCTAVIA|SUPERB|LEON|A3\b|A4\b|A6\b|Q5\b|Q7\b|TIGUAN|TOUAREG|SHARAN|ALHAMBRA|FABIA|POLO|TOURAN|CADDY|YETI|ROOMSTER|RAPID|IBIZA|TOLEDO|KAROQ|KODIAQ|ATECA|TARRACO|ARTEON|X3\b|X5\b|V70|XC70|XC60|XC90|V60|V90|V50)\b/i;

export function inferTailgateRustMaterial(makeModel: string, haystack = ""): TailgateRustMaterial {
  const hay = `${makeModel}\n${haystack}`;
  if (EXPLICIT_NON_STEEL_TAILGATE_RE.test(hay)) return "non_steel";
  if (EXPLICIT_STEEL_TAILGATE_RE.test(hay)) return "steel";
  if (NON_STEEL_TAILGATE_MODEL_RE.test(hay)) return "non_steel";
  if (STEEL_TAILGATE_RUST_CLASSIC_RE.test(hay)) return "steel";
  return "unknown";
}

export function winterSaltTypicalSpots(material: TailgateRustMaterial): readonly string[] {
  if (material === "steel") {
    return [
      WINTER_SALT_CORE_SPOTS_LV[0],
      WINTER_SALT_CORE_SPOTS_LV[1],
      WINTER_SALT_STEEL_TAILGATE_SPOT_LV,
      WINTER_SALT_CORE_SPOTS_LV[2],
    ];
  }
  return WINTER_SALT_CORE_SPOTS_LV;
}

export function winterSaltTailgateMaterialFromPrompt(prompt: string): TailgateRustMaterial | null {
  if (!winterSaltRustRequiredInPrompt(prompt)) return null;
  if (/Bagāžnieka vāks:\s*tērauds/i.test(prompt)) return "steel";
  if (/Bagāžnieka vāks:\s*plastmasa/i.test(prompt)) return "non_steel";
  if (/Bagāžnieka vāks:\s*materiāls nav/i.test(prompt)) return "unknown";
  return "unknown";
}

export type WinterSaltRustAnalysis = {
  required: boolean;
  inWinterSaltRegion: boolean;
  yearsInRegion: number | null;
  vehicleAgeYears: number | null;
  isSuvCrossoverWagon: boolean;
  makeModel: string;
  tailgateMaterial: TailgateRustMaterial;
  typicalSpots: readonly string[];
  evidencedCountries: readonly string[];
};

export function winterSaltRustRequiredInPrompt(prompt: string): boolean {
  return /Ziemas sāls \/ rūsas ekspozīcija[\s\S]{0,1200}Statuss: OBLIGĀTI/i.test(
    prompt ?? "",
  );
}

function dateMs(raw: string | undefined): number {
  if (!raw?.trim()) return Number.NEGATIVE_INFINITY;
  const ms = parseDotOrIsoDateToMs(raw);
  return ms > 0 ? ms : Number.NEGATIVE_INFINITY;
}

function yearsBetween(thenMs: number, nowMs: number): number | null {
  if (!Number.isFinite(thenMs) || thenMs < 0) return null;
  return Math.max(0, Math.floor((nowMs - thenMs) / MS_YEAR));
}

function isWinterSaltCountry(raw: string | undefined): boolean {
  const t = (raw ?? "").trim();
  if (!t) return false;
  if (t === CSDD_MILEAGE_COUNTRY_LV) return true;
  if (RUST_BELT.some((c) => c.re.test(t))) return true;
  return SOUTH_GERMANY_RE.test(t) || EAST_GERMANY_RE.test(t);
}

function registryBlock(
  sourceBlocks: WorkspaceSourceBlocks | null | undefined,
  key: keyof WorkspaceSourceBlocks,
): VinRegistryBlockState | undefined {
  const value = sourceBlocks?.[key];
  if (!value || typeof value !== "object") return undefined;
  // car.info citas valsts tirgus lapa (piem. Dānija) nav Zviedrijas pierādījums (03.12, Saab DK→LV).
  if (key === "carinfo" && carinfoMarketIsNotSweden(value as VinRegistryBlockState)) return undefined;
  if (!("mileage" in value) && !("ownersSummary" in value)) return undefined;
  return value as VinRegistryBlockState;
}

function collectHaystack(input: {
  csdd: CsddFormFields;
  sourceBlocks?: WorkspaceSourceBlocks | null;
  extraHaystack?: string;
  /**
   * 04.12 (A11): valstīm - bez AI rakstītajiem komentāriem (CSDD / dīlera komentārs, foto analīze, pārdevēja
   * portrets). Citādi viena aģenta izdomāta valsts nākamajam kļūst par «fiksētu ekspluatāciju».
   */
  forCountries?: boolean;
}): string {
  const listing = input.sourceBlocks?.listing_analysis;
  const vi = input.sourceBlocks?.auto_records?.outvinReport?.vehicleInfo;
  const ai = input.forCountries === true;
  return [
    input.csdd.makeModel,
    ai ? "" : input.csdd.comments,
    input.csdd.previousRegistrationCountry,
    listing?.listingPasteRaw,
    listing?.listingSalesContext,
    ai ? "" : listing?.photoAnalysis,
    ai ? "" : listing?.sellerPortrait,
    vi?.countryRegion,
    ai ? "" : input.sourceBlocks?.auto_records?.comments,
    input.extraHaystack,
  ]
    .filter((s): s is string => Boolean(s?.trim()))
    .join("\n");
}

function parseYearsFromText(hay: string): number | null {
  const a = YEARS_IN_REGION_TEXT_RE.exec(hay);
  const b = REGION_YEARS_FLIP_RE.exec(hay);
  const n = Number(a?.[1] ?? b?.[1] ?? "");
  if (!Number.isFinite(n) || n < 1 || n > 40) return null;
  return n;
}

function parseYearHint(raw: string): number | null {
  const iso = /^(\d{4})/.exec(raw.trim());
  if (iso) {
    const y = Number(iso[1]);
    if (y >= 1985 && y <= 2100) return y;
  }
  const dotted = /(\d{2})\.(\d{2})\.(\d{4})/.exec(raw);
  if (dotted) {
    const y = Number(dotted[3]);
    if (y >= 1985 && y <= 2100) return y;
  }
  return null;
}

/**
 * 04.12 (A11): valsts ir «fiksēta» tikai ar reģistra faktu rindām (nobraukums, hronoloģija, negadījumi) vai
 * īpašniekiem. Ielases piezīme («VIN nav reģistrā»), RAW vai komentārs NAV pierādījums, ka auto tur bijis.
 */
export function registryBlockHasCountryFacts(b: VinRegistryBlockState | null | undefined): boolean {
  if (!b) return false;
  const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  // Rinda tikai ar valsts nosaukumu (bez datuma / km / notikuma) nav fakts.
  return (
    (b.mileage ?? []).some((r) => vinRegistryMileageRowHasData(r) && Boolean(t(r.date) || t(r.odometer))) ||
    (b.timeline ?? []).some((r) => vinRegistryTimelineRowHasData(r) && Boolean(t(r.date) || t(r.event))) ||
    (b.incidents ?? []).some((r) => vinRegistryIncidentRowHasData(r) && Boolean(t(r.date) || t(r.amount))) ||
    t(b.ownersSummary).length > 0
  );
}

function pushRegistryDates(b: VinRegistryBlockState | undefined, times: number[]): void {
  if (!b || !vinRegistryBlockHasContent(b)) return;
  for (const row of [...(b.mileage ?? []), ...(b.timeline ?? []), ...(b.incidents ?? [])]) {
    const ms = dateMs(row.date);
    if (ms > 0) times.push(ms);
  }
}

function earliestWinterSaltMs(
  csdd: CsddFormFields,
  sourceBlocks?: WorkspaceSourceBlocks | null,
): number | null {
  const times: number[] = [];
  for (const row of csdd.ownerRegistrationEvents ?? []) {
    const ms = dateMs(row.date);
    if (ms > 0) times.push(ms);
  }
  for (const row of csdd.technicalInspectionHistory ?? []) {
    const ms = dateMs(row.date);
    if (ms > 0) times.push(ms);
  }
  for (const row of csdd.mileageHistory ?? []) {
    const country = row.country.trim();
    if (country && !isWinterSaltCountry(country)) continue;
    const ms = dateMs(row.date);
    if (ms > 0) times.push(ms);
  }
  const firstReg = dateMs(csdd.firstRegistration);
  const importedFromElsewhere = Boolean(csdd.previousRegistrationCountry.trim()) &&
    !isWinterSaltCountry(csdd.previousRegistrationCountry);
  if (firstReg > 0 && !importedFromElsewhere) times.push(firstReg);
  if (sourceBlocks) {
    for (const spec of RUST_BELT) {
      for (const key of spec.registryKeys ?? []) {
        pushRegistryDates(registryBlock(sourceBlocks, key), times);
      }
    }
  }
  if (times.length === 0) return null;
  return Math.min(...times);
}

/**
 * 01.12 (A11): teksta pieminējums ar noliegumu („Latvijā nav reģistrēts”, „Somijas reģistrā datu nav”,
 * „car.info šo VIN neatrada (… Somija)”) nav pierādījums, ka auto tur ekspluatēts. Šādus teikumus izmet.
 */
const COUNTRY_NEGATION_RE =
  /(?<!\p{L})(?:nav|netika|nevien\p{L}*|neatrad\p{L}*|nekonstatē\p{L}*|nefiksē\p{L}*|not\s+found|no\s+records?|no\s+data)(?!\p{L})/iu;

/** Teikums -> teikuma daļas, dalot pie komatiem ārpus iekavām („X neatrada (A, B, C)” paliek kopā). */
function splitClauses(sentence: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of sentence) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === "," || ch === ";")) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

export function stripNegatedCountryMentions(hay: string): string {
  return hay
    .split(/(?<=[.!?])\s+|\n|<br\s*\/?>/i)
    .flatMap(splitClauses)
    .filter((part) => !COUNTRY_NEGATION_RE.test(part))
    .join("\n");
}

/** Valsts fiksēta reģistros / nobraukuma rindās / iepriekšējās reģistrācijas laukā (ne tikai tekstā). */
function hasRegistryWinterSaltEvidence(csdd: CsddFormFields, sourceBlocks: WorkspaceSourceBlocks | null | undefined): boolean {
  const hasLvRegistry =
    (csdd.technicalInspectionHistory ?? []).some((r) => r.date.trim()) ||
    (csdd.ownerRegistrationEvents ?? []).some((r) => r.date.trim() || r.label.trim()) ||
    (csdd.mileageHistory ?? []).some((row) => isWinterSaltCountry(row.country));
  if (hasLvRegistry) return true;
  if (isWinterSaltCountry(csdd.previousRegistrationCountry)) return true;
  return RUST_BELT.some((spec) =>
    (spec.registryKeys ?? []).some((key) => registryBlockHasCountryFacts(registryBlock(sourceBlocks, key))),
  );
}

function evidencedWinterSaltCountries(input: {
  csdd: CsddFormFields;
  sourceBlocks?: WorkspaceSourceBlocks | null;
  hay: string;
}): string[] {
  const out: string[] = [];
  const add = (name: string) => {
    if (!out.includes(name)) out.push(name);
  };
  const csdd = input.csdd;
  const hay = stripNegatedCountryMentions(input.hay);
  const hasLvRegistry =
    (csdd.technicalInspectionHistory ?? []).some((r) => r.date.trim()) ||
    (csdd.ownerRegistrationEvents ?? []).some((r) => r.date.trim() || r.label.trim()) ||
    (csdd.mileageHistory ?? []).some((row) => /latvij/i.test(row.country) || row.country.trim() === CSDD_MILEAGE_COUNTRY_LV);
  if (hasLvRegistry || /latvij/i.test(hay) || (isWinterSaltCountry(csdd.previousRegistrationCountry) && /latvij/i.test(csdd.previousRegistrationCountry))) {
    add("Latvija");
  }
  for (const spec of RUST_BELT) {
    if (spec.name === "Latvija") continue;
    const registryHit = (spec.registryKeys ?? []).some((key) =>
      registryBlockHasCountryFacts(registryBlock(input.sourceBlocks, key)),
    );
    const mileageHit = (csdd.mileageHistory ?? []).some((row) => spec.re.test(row.country));
    if (registryHit || mileageHit || spec.re.test(hay) || spec.re.test(csdd.previousRegistrationCountry)) {
      add(spec.name);
    }
  }
  if (SOUTH_GERMANY_RE.test(hay) || SOUTH_GERMANY_RE.test(csdd.previousRegistrationCountry)) {
    add("Vācijas lejasdaļa");
  }
  if (EAST_GERMANY_RE.test(hay) || EAST_GERMANY_RE.test(csdd.previousRegistrationCountry)) {
    add("Austrumvācija");
  }
  return out;
}

function inWinterSaltRegion(
  csdd: CsddFormFields,
  sourceBlocks: WorkspaceSourceBlocks | null | undefined,
  hay: string,
): boolean {
  return evidencedWinterSaltCountries({ csdd, sourceBlocks, hay }).length > 0;
}

export function analyzeWinterSaltRust(input: {
  csdd?: CsddFormFields | null;
  sourceBlocks?: WorkspaceSourceBlocks | null;
  extraHaystack?: string;
  nowMs?: number;
}): WinterSaltRustAnalysis {
  const csdd = input.csdd ?? emptyCsddFields();
  const nowMs = input.nowMs ?? Date.now();
  const hay = collectHaystack({
    csdd,
    sourceBlocks: input.sourceBlocks,
    extraHaystack: input.extraHaystack,
  });
  const makeModel = csdd.makeModel.trim();
  const isSuvCrossoverWagon = SUV_CROSSOVER_WAGON_RE.test(`${makeModel}\n${hay}`);
  const tailgateMaterial = inferTailgateRustMaterial(makeModel, hay);
  const countryHay = collectHaystack({ csdd, sourceBlocks: input.sourceBlocks, extraHaystack: input.extraHaystack, forCountries: true });
  const evidencedCountries = evidencedWinterSaltCountries({
    csdd,
    sourceBlocks: input.sourceBlocks ?? null,
    hay: countryHay,
  });
  const region = evidencedCountries.length > 0;

  const firstRegYear = parseYearHint(csdd.firstRegistration);
  const vehicleAgeYears =
    firstRegYear != null
      ? Math.max(0, new Date(nowMs).getUTCFullYear() - firstRegYear)
      : yearsBetween(dateMs(csdd.firstRegistration), nowMs);

  const fromDates = yearsBetween(
    earliestWinterSaltMs(csdd, input.sourceBlocks) ?? Number.NEGATIVE_INFINITY,
    nowMs,
  );
  const fromText = parseYearsFromText(stripNegatedCountryMentions(countryHay));
  let yearsInRegion =
    fromDates != null && fromText != null ? Math.max(fromDates, fromText) : (fromDates ?? fromText);
  // 01.12 (A11): visu auto vecumu pieņem kā gadus reģionā tikai, ja reģions fiksēts reģistros (ne tikai tekstā)
  // un auto nav ievests no valsts ārpus rūsas joslas (piem. Nīderlande) - citādi „piecu gadu ekspluatācija” ir izdomāta.
  const importedFromOutside =
    Boolean(csdd.previousRegistrationCountry.trim()) && !isWinterSaltCountry(csdd.previousRegistrationCountry);
  if (
    yearsInRegion == null &&
    region &&
    vehicleAgeYears != null &&
    !importedFromOutside &&
    hasRegistryWinterSaltEvidence(csdd, input.sourceBlocks)
  ) {
    yearsInRegion = vehicleAgeYears;
  }

  const yearsOk = yearsInRegion != null && yearsInRegion >= 3;
  const suvWithUse = isSuvCrossoverWagon && yearsInRegion != null && yearsInRegion >= 1;
  const oldWithUse =
    vehicleAgeYears != null && vehicleAgeYears >= 8 && yearsInRegion != null && yearsInRegion >= 1;
  const required = region && (yearsOk || suvWithUse || oldWithUse);

  return {
    required,
    inWinterSaltRegion: region,
    yearsInRegion,
    vehicleAgeYears,
    isSuvCrossoverWagon,
    makeModel,
    tailgateMaterial,
    typicalSpots: winterSaltTypicalSpots(tailgateMaterial),
    evidencedCountries,
  };
}

/** Kompakts prompta bloks — tukšs, ja ekspozīcija nav obligāta. */
export function buildWinterSaltRustBrief(input: {
  csdd?: CsddFormFields | null;
  sourceBlocks?: WorkspaceSourceBlocks | null;
  extraHaystack?: string;
  nowMs?: number;
}): string {
  const c = analyzeWinterSaltRust(input);
  if (!c.required) return "";
  const lines: string[] = [
    "### Ziemas sāls / rūsas ekspozīcija (deterministisks — NEIZDOMĀ pretējo)",
    "- Statuss: OBLIGĀTI",
  ];
  if (c.makeModel) lines.push(`- Marka/modelis: ${c.makeModel}`);
  if (c.yearsInRegion != null) {
    lines.push(
      `- Gadi ziemas sāls / rūsas joslā (${c.evidencedCountries.join(", ") || "fiksētās valstis"}): ~${c.yearsInRegion}`,
    );
  }
  if (c.evidencedCountries.length > 0) {
    lines.push(
      `- Ekspluatācija fiksēta: ${c.evidencedCountries.join(", ")}. Citas valstis NENOSAUK.`,
    );
  }
  if (c.vehicleAgeYears != null) lines.push(`- Auto vecums: ~${c.vehicleAgeYears} gadi`);
  if (c.isSuvCrossoverWagon) {
    lines.push("- Virsbūves klase: SUV / krosovers / universālis — arkām un sliekšņiem sāls sasniedz ātrāk.");
  }
  if (c.tailgateMaterial === "steel") {
    lines.push(
      "- Bagāžnieka vāks: tērauds. Nosauc arī malu ap numura zīmes apgaismojumu.",
    );
  } else if (c.tailgateMaterial === "non_steel") {
    lines.push(
      "- Bagāžnieka vāks: plastmasa / stiklašķiedra / kompozīts / alumīnijs. NENOSAUKT bagāžnieka vāka malu kā rūsas vietu. Rūsa tur neaug. Aizmugurē, ja jāmin: eņģu plāksnes, slēdzenes ligzda, numura rāmis uz metāla, ne pats vāks.",
    );
  } else {
    lines.push(
      "- Bagāžnieka vāks: materiāls nav droši zināms. NENOSAUKT bagāžnieka vāku kā rūsas vietu pēc noklusējuma. Tikai arkas, sliekšņi, apakšdaļa.",
    );
  }
  lines.push(
    "- OBLIGĀTI „1. Tehnisko risku analīze”: viena rindkopa - paaugstināta rūsas varbūtība pēc ziemas sāls, NE pierādīts defekts. Cinkota virsbūve (Audi u.c.) to NEATCEĻ. Svaiga vai tīra TA to NEATCEĻ - TA neredz rūsu zem arku oderēm un sliekšņu apakšā.",
    `- OBLIGĀTI „2. Ieteikumi klātienes apskatei”: nosauc vietas vārdā — ${c.typicalSpots.join("; ")}.`,
    "- Anti-atkārtošanās šo tēmu NEATSAUC. Neizdomā, ka rūsa jau ir fiksēta — saki, ka tā jāmeklē šajās vietās.",
  );
  return lines.join("\n");
}

function evidencedItalyFranceCountries(input: {
  csdd: CsddFormFields;
  hay: string;
}): string[] {
  const out: string[] = [];
  const blob = `${input.hay}\n${input.csdd.previousRegistrationCountry}\n${(input.csdd.mileageHistory ?? []).map((r) => r.country).join("\n")}`;
  if (ITALY_RE.test(blob)) out.push("Itālija");
  if (FRANCE_RE.test(blob)) out.push("Francija");
  return out;
}

export function southernEuropeVisualCautionInPrompt(prompt: string): boolean {
  return /Itālija \/ Francija: vizuālā piesardzība[\s\S]{0,800}Statuss: VIZUĀLA PIESARDZĪBA/i.test(
    prompt ?? "",
  );
}

/** Kompakts prompta bloks - tukšs, ja IT/FR datos nav. */
export function buildSouthernEuropeVisualCautionBrief(input: {
  csdd?: CsddFormFields | null;
  sourceBlocks?: WorkspaceSourceBlocks | null;
  extraHaystack?: string;
}): string {
  const csdd = input.csdd ?? emptyCsddFields();
  const hay = collectHaystack({
    csdd,
    sourceBlocks: input.sourceBlocks,
    extraHaystack: input.extraHaystack,
  });
  const countries = evidencedItalyFranceCountries({ csdd, hay });
  if (countries.length === 0) return "";
  return [
    "### Itālija / Francija: vizuālā piesardzība (deterministisks - NEIZDOMĀ pretējo)",
    "- Statuss: VIZUĀLA PIESARDZĪBA",
    `- Ekspluatācija fiksēta: ${countries.join(", ")}. Citas valstis NENOSAUK.`,
    "- Klientam: biežāk pārkrāsoti paneļi un kosmētiski defekti, plānāka servisa vēsture. Rūsa parasti zemāka nekā ziemeļos. Neizdomā, ka defekti jau ir.",
    "- OBLIGĀTI „2. Ieteikumi”: īsa piezīme par vizuālo piesardzību un krāsas mērītāju. „1. Tehnisko risku analīze”: maksimums viens teikums. Ziemas sāls rūsas šablonu NERAKSTI, ja rūsas joslas brīfa NAV.",
  ].join("\n");
}
