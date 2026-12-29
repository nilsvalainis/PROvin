/**
 * Risku sadaļu PAMATOJUMA likums.
 *
 * 29.12.2026 (Nils: «riski ir pārāk maigi», «nekad ‘nav zināms’ tikai tāpēc, ka koda nav bāzē») - jaunākais lēmums,
 * pārāks par 17.12 sargu. Sadaļa PALIEK, ja tai ir pamats kādā no šiem:
 *  (a) zināšanu bāzes fakts šim kodam / ģimenei (spēcīga koda kaite no kartes, KB ieraksts, sadales tabula);
 *  (b) obligātais kontrolsaraksta punkts no datiem (siksna/ķēde un otrā piedziņa, divmasu spararats un sajūgs
 *      manuālajai / divsajūgu kārbai, faktiskie eļļas intervāli, DPF/EGR dīzelim, DPF likums pie ārvalsts apskates);
 *  (c) pasūtījuma datu signāls (dīlera / servisa ieraksts, bojājums, CSDD apskate, rūsa / reģions, mezgls datos minēts);
 *  (d) agregāts identificēts no datiem (kārbas tips / kods, piedziņa, degviela, tilpums, jauda).
 * IZMET tikai:
 *  - sadaļu, kas runā pretī datiem (ķēde dzinējam ar siksnu, DPF benzīnam, sajūgs hidrotransformatora automātam
 *    bez pamata, pilnpiedziņa auto ar vienas ass piedziņu, plēve bez datiem);
 *  - dublikātu (tas pats mezgls otrreiz);
 *  - sadaļu bez neviena pamata (ja vismaz viena pamatota paliek);
 *  - teikumu, kas apgalvo veiktu pārbaudi vai dīlera ierakstu, kura datos nav.
 * Katram izmetumam ir iemesls (`dropped`), ko kods liek operatora karogos - klusas izmešanas vairs nav.
 *
 * Bez `signals` (vecie izsaukumi / v1 bez datiem) darbojas 17.12 kārtība: paliek tikai sadaļas ar spēcīgu koda
 * kaiti, sadales tabulu vai dīlera ierakstu (Golf «Droseļvārsts un EGR», BMW «Panorāmas lūkas drenāža»).
 *
 * Papildus: ja kartē riskam ir dīlera ieraksts, tekstā tas jāmin kā datu atradums (BMW 2. kārta: DF1).
 *
 * Tīrs fails.
 */
import type {
  TechnicalRiskCodeKnownIssue,
  TechnicalRiskMap,
  TechnicalRiskMapItem,
} from "@/lib/admin-ai-technical-risk-map-types";
import { detectDealerComponents, type DealerComponentId } from "@/lib/admin-ai-dealer-facts";
import { textContradictsGearbox, type CanonicalGearbox } from "@/lib/gearbox-kind-guard";
import {
  FIXED_TAIL_HEADING_RE,
  joinRiskSections,
  prefixes,
  splitRiskSections,
  wordPrefixSet,
  type RiskSection,
} from "@/lib/tech-risk-text-postprocess";

/** Datu signāli no pasūtījuma (aprēķina `tech-risk-ground-signals.ts`). Visi lauki neobligāti. */
export type RiskGroundSignals = {
  fuel?: "petrol" | "diesel" | "electric" | "hybrid" | "lpg" | "unknown";
  /** Kanoniskā kārba (tips + avoti); pretrunu pārbaudei. */
  gearbox?: CanonicalGearbox | null;
  /** Kārbas kods no datiem (DQ381, ZF 8HP u.c.). */
  gearboxCode?: string;
  /** Gāzu sadales piedziņa no verificētas tabulas vai KB. */
  timingDrive?: "belt" | "chain" | "gears" | null;
  /** KB zina otro piedziņu (piem. eļļas sūkņa siksna eļļā). */
  secondaryDrive?: boolean;
  /** Pilnpiedziņa: true / false (zināms, ka vienas ass) / null. */
  awd?: boolean | null;
  /** Dzinējs identificēts: kods vai degviela + tilpums / jauda. */
  engineIdentified?: boolean;
  /** KB fakti šim kodam vai ģimenei (mezglu nosaukumi). */
  kbComponents?: readonly string[];
  latestKm?: number | null;
  /** Servisa datos ir eļļas maiņu ieraksti. */
  oilIntervalData?: boolean;
  /** Faktiskie intervāli >= 25 000 km vai >= 24 mēn. */
  longOilIntervals?: boolean;
  /** Dīzelis, 1. reģ. >= 2013, pēdējā apskate ārvalstī, Latvijā daļiņu mērījuma nav. */
  dpfForeignInspection?: boolean;
  /** CSDD fiksēts cieto daļiņu pārsniegums. */
  csddParticulate?: boolean;
  /** Ziemas sāls ekspozīcija (OBLIGĀTI). */
  rustExposure?: boolean;
  /** Avotu datos fiksēts aplīmējums. */
  wrapFilm?: boolean;
  /** Dīlera datos ir ieraksti (ja false - apgalvojums «pēc dīlera datiem …» nav pamatots). */
  hasDealerData?: boolean;
  /** Pasūtījuma datu teksts (avotu komentāri, dīlera darbi, CSDD, sludinājums) - mezgla minējumam (c). */
  dataText?: string;
};

export type RiskGroundingContext = {
  codeKnownIssues?: readonly TechnicalRiskCodeKnownIssue[];
  risks?: readonly TechnicalRiskMapItem[];
  /** Pārbaudītas sadales piedziņas tips (tabula / apstiprināts kešs); sadaļa pamatota tikai, ja virsraksts tam atbilst. */
  timingDrive?: "belt" | "chain" | "gears" | null;
  /** Mezgli, kuru darbs ir dīlera datos. */
  dealerComponents?: ReadonlySet<DealerComponentId>;
  /** 29.12: datu signāli. Bez tiem - 17.12 kārtība. */
  signals?: RiskGroundSignals | null;
};

export type RiskGroundBasis = "kb" | "checklist" | "data" | "identified";

export type DroppedRiskSection = {
  heading: string;
  reason: string;
};

export type RiskGroundingResult = {
  text: string;
  /** Izmestās sadaļas / teikumi ar iemeslu (operatora karogiem). */
  dropped: DroppedRiskSection[];
};

const TIMING_HEADING_RE: Record<"belt" | "chain" | "gears", RegExp> = {
  belt: /zobsiksn|sadales\s+siksn/iu,
  chain: /ķēd/iu,
  gears: /zobrat/iu,
};

// ---------------------------------------------------------------------------------------------
// Mezglu taksonomija (virsrakstam)
// ---------------------------------------------------------------------------------------------

export type RiskComponentId =
  | "timing"
  | "secondary_drive"
  | "dmf"
  | "dpf"
  | "egr"
  | "scr"
  | "oil_intervals"
  | "rust"
  | "wrap"
  | "gearbox"
  | "awd"
  | "turbo"
  | "injection"
  | "cooling"
  | "engine"
  | "hv_battery"
  | "air_suspension";

const COMPONENT_RES: ReadonlyArray<[RiskComponentId, RegExp]> = [
  ["secondary_drive", /eļļas\s+sūkņ\p{L}*[^.]{0,40}(?:siksn|ķēd)|(?:siksn|ķēd)\p{L}*[^.]{0,40}eļļas\s+sūkņ|otr[āa]\s+(?:zob)?siksn|siksn\p{L}*\s+eļļā/iu],
  ["timing", /zobsiksn|sadales\s+(?:siksn|ķēd|piedziņ)|(?<![\p{L}])ķēd(?:e|es|i|u)?(?![\p{L}])|timing/iu],
  ["dmf", /divmasu|spararat|(?<![\p{L}])sajūg/iu],
  ["dpf", /(?<![\p{L}])(?:DPF|GPF|OPF|FAP)(?![\p{L}])|daļiņu\s+filtr|sodrēj\p{L}*\s+filtr|kvēpu\s+filtr/iu],
  ["egr", /(?<![\p{L}])EGR(?![\p{L}])|recirkulāc/iu],
  ["scr", /AdBlue|(?<![\p{L}])SCR(?![\p{L}])|NOx/iu],
  ["oil_intervals", /eļļas\s+(?:maiņ\p{L}*\s+)?interv|eļļas\s+maiņ/iu],
  ["rust", /rūs|korozij/iu],
  ["wrap", /plēv|aplīm|(?<![\p{L}])PPF(?![\p{L}])|vinil/iu],
  ["awd", /pilnpiedziņ|haldex|4\s?motion|quattro|xdrive|4matic|reduktor|kardān|sadales\s+kārb|torsen/iu],
  ["gearbox", /kārb|transmisij|mehatronik|divsajūg|(?<![\p{L}])(?:DSG|DCT|PDK|EDC|CVT)(?![\p{L}])|(?<![\p{L}])DQ\d{3}|hidrotransformator|s[\s-]?tronic|tiptronic|steptronic|(?<![\p{L}])ZF(?![\p{L}])|\d?HP\d{2}/iu],
  ["hv_battery", /augstsprieguma|vilces\s+akumulator|hibrīd\p{L}*\s+(?:sistēm|akumulator|baterij)|(?<![\p{L}])(?:HV|PHEV|BEV)(?![\p{L}])|baterij/iu],
  ["air_suspension", /pneimatisk\p{L}*\s+(?:balstiekārt|piekar)|gaisa\s+(?:balstiekārt|piekar)|airmatic/iu],
  ["turbo", /turb/iu],
  ["injection", /iesmidzin|sprausl|augstspiediena\s+(?:degvielas\s+)?sūkn|degvielas\s+sūkn|degvielas\s+sistēm|common\s*rail/iu],
  ["cooling", /ūdens\s+sūkn|termostat|dzesē|radiator/iu],
  ["engine", /dzinēj|motor|eļļas\s+(?:patēriņ|noplūd|sūkn|spiedien)|blīv|balansvārpst|klaņ|virzuļ|galv|kloķvārpst|sadales\s+vārpst|bīdītāj|aizdedz|ieplūd|kartera|vārst/iu],
];

/** Mezgli, kas ir viena dzinēja / kārbas / piedziņas daļa: pamats (d), ja agregāts identificēts. */
const ENGINE_UNIT: ReadonlySet<RiskComponentId> = new Set(["timing", "secondary_drive", "turbo", "injection", "cooling", "engine", "egr", "oil_intervals"]);
/** Konkrēti mezgli dublikātu pārbaudei (vispārīgais «engine» nē - divas dažādas dzinēja problēmas nav dublikāts). */
const DEDUPE_IDS: ReadonlySet<RiskComponentId> = new Set([
  "timing", "secondary_drive", "dmf", "dpf", "oil_intervals", "rust", "wrap", "awd", "hv_battery", "air_suspension",
]);

export function riskHeadingComponents(heading: string): RiskComponentId[] {
  return COMPONENT_RES.filter(([, re]) => re.test(heading)).map(([id]) => id);
}

// ---------------------------------------------------------------------------------------------
// 17.12 pamats (spēcīga koda kaite, tabula, dīleris)
// ---------------------------------------------------------------------------------------------

/**
 * Spēcīga koda kaite: apstiprināta, confidence high, vismaz viens avots nav forums.
 * Ja verifikācija nav notikusi nevienai kaitei (visas «unchecked») - nepārbaudītā high ar ne-foruma avotu arī der.
 */
export function isStrongKnownIssue(i: TechnicalRiskCodeKnownIssue, verifierRan: boolean): boolean {
  const okVerification = i.verification === "confirmed" || (!verifierRan && i.verification !== "rejected");
  return okVerification && i.confidence === "high" && (i.sources ?? []).some((s) => s.type !== "forum");
}

function overlaps(a: string, b: string): boolean {
  const set = wordPrefixSet(b);
  return prefixes(a).some((p) => set.has(p));
}

/** Virsraksta daļas: «Aizdedzes sistēma un vārstu mehānisms» -> [«Aizdedzes sistēma», «vārstu mehānisms»]. */
export function headingParts(heading: string): string[] {
  return heading
    .split(/\s+un\s+|,\s*|\s*\/\s*|\s+ar\s+|\s+-\s+/u)
    .map((p) => p.trim())
    .filter(Boolean);
}

function hasDealerEvidence(r: TechnicalRiskMapItem): boolean {
  return Boolean((r.already_done_evidence ?? "").trim());
}

function makeLegacyGroundedPart(ctx: RiskGroundingContext) {
  const issues = ctx.codeKnownIssues ?? [];
  const verifierRan = issues.some((i) => i.verification === "confirmed" || i.verification === "rejected");
  const strong = issues.filter((i) => isStrongKnownIssue(i, verifierRan));
  const evidenceRisks = (ctx.risks ?? []).filter(hasDealerEvidence);
  return (part: string): boolean => {
    if (strong.some((i) => overlaps(i.component_lv, part))) return true;
    if (ctx.timingDrive && TIMING_HEADING_RE[ctx.timingDrive].test(part)) return true;
    if (evidenceRisks.some((r) => overlaps(r.component, part))) return true;
    if (ctx.dealerComponents && detectDealerComponents(part).some((c) => ctx.dealerComponents!.has(c))) return true;
    return false;
  };
}

// ---------------------------------------------------------------------------------------------
// 29.12: pretrunas un pamati no datiem
// ---------------------------------------------------------------------------------------------

const PETROL_PARTICULATE_OK_RE = /(?<![\p{L}])(?:GPF|OPF)(?![\p{L}])|benzīn/iu;
const DIESEL_ONLY_DPF_RE = /(?<![\p{L}])(?:DPF|FAP)(?![\p{L}])|dīzeļ/iu;
const EXHAUST_OR_OIL_RE = /izplūd|(?<![\p{L}])(?:DPF|GPF|EGR|AdBlue|SCR)(?![\p{L}])|daļiņu\s+filtr|turb|eļļas\s+(?:maiņ|interv)|zobsiksn|sadales\s+ķēd|iesmidzin|sprausl/iu;

function isPetrolLike(fuel: RiskGroundSignals["fuel"]): boolean {
  return fuel === "petrol" || fuel === "lpg";
}

/** Pretruna ar datiem (sadaļa ārā) vai null. */
export function riskSectionContradiction(
  heading: string,
  body: string,
  ids: readonly RiskComponentId[],
  s: RiskGroundSignals,
  kbHas: (re: RegExp) => boolean,
): string | null {
  const has = (id: RiskComponentId) => ids.includes(id);
  if (s.timingDrive === "belt" && has("timing") && !has("secondary_drive") && /ķēd/iu.test(heading) && !/siksn/iu.test(heading)) {
    return "pretrunā sadales piedziņai (dzinējam ir zobsiksna)";
  }
  if (s.timingDrive === "chain" && has("timing") && !has("secondary_drive") && /zobsiksn|sadales\s+siksn/iu.test(heading) && !/ķēd/iu.test(heading)) {
    return "pretrunā sadales piedziņai (dzinējam ir sadales ķēde)";
  }
  if (s.fuel === "electric" && EXHAUST_OR_OIL_RE.test(heading)) {
    return "elektroauto nav izplūdes / dzinēja eļļas / sadales mezglu";
  }
  if (isPetrolLike(s.fuel) && has("dpf") && (DIESEL_ONLY_DPF_RE.test(heading) || !PETROL_PARTICULATE_OK_RE.test(`${heading} ${body}`))) {
    return "dīzeļa daļiņu filtrs (DPF) benzīna dzinējam";
  }
  if (isPetrolLike(s.fuel) && has("scr")) return "AdBlue / SCR benzīna dzinējam";
  if (s.gearbox && !s.gearbox.conflict && textContradictsGearbox(heading, s.gearbox)) {
    return `pretrunā kārbas tipam (${s.gearbox.labelLv || s.gearbox.kind})`;
  }
  if (
    s.gearbox &&
    !s.gearbox.conflict &&
    s.gearbox.kind === "torque_converter" &&
    has("dmf") &&
    !has("awd") &&
    !kbHas(/spararat|sajūg/iu) &&
    !(s.dataText && /spararat|sajūg/iu.test(s.dataText))
  ) {
    return "sajūgs / divmasu spararats hidrotransformatora automātam bez pamata datos vai zināšanu bāzē";
  }
  if (s.awd === false && has("awd") && !has("gearbox")) return "pilnpiedziņas mezgls auto ar vienas ass piedziņu";
  if (has("hv_battery") && (s.fuel === "diesel" || isPetrolLike(s.fuel)) && /augstsprieguma|vilces|hibrīd|(?<![\p{L}])(?:HV|PHEV|BEV)(?![\p{L}])/iu.test(heading)) {
    return "augstsprieguma akumulators auto bez hibrīda / elektriskās piedziņas";
  }
  if (has("wrap") && !s.wrapFilm) return "aplīmējums (plēve) avotu datos nav fiksēts";
  return null;
}

/** Pamats sadaļai no 29.12 avotiem (vai null). */
export function riskSectionBasis(
  heading: string,
  ids: readonly RiskComponentId[],
  s: RiskGroundSignals,
  kbHas: (re: RegExp) => boolean,
): RiskGroundBasis | null {
  const has = (id: RiskComponentId) => ids.includes(id);
  const diesel = s.fuel === "diesel";
  const gbKind = s.gearbox?.kind ?? "unknown";
  // (b) obligātais kontrolsaraksts
  if (has("timing") && (s.timingDrive === "belt" || s.timingDrive === "chain")) return "checklist";
  if (has("secondary_drive") && s.secondaryDrive) return "checklist";
  if (has("dmf") && (gbKind === "manual" || gbKind === "dct")) return "checklist";
  if ((has("dpf") || has("egr") || has("scr")) && diesel) return "checklist";
  if (has("dpf") && (s.dpfForeignInspection || s.csddParticulate)) return "checklist";
  if (has("oil_intervals") && s.longOilIntervals) return "checklist";
  // (a) zināšanu bāze šim kodam / ģimenei
  if ((s.kbComponents ?? []).some((c) => overlaps(c, heading))) return "kb";
  // (c) datu signāli
  if (has("oil_intervals") && s.oilIntervalData) return "data";
  if (has("rust") && (s.rustExposure || (s.dataText != null && /rūs|korozij/iu.test(s.dataText)))) return "data";
  if (has("wrap") && s.wrapFilm) return "data";
  if (s.dataText && headingParts(heading).some((p) => overlaps(p, s.dataText!))) return "data";
  // (d) identificēts agregāts
  if (s.engineIdentified && ids.some((id) => ENGINE_UNIT.has(id))) return "identified";
  if (has("dpf") && s.engineIdentified && s.fuel != null && s.fuel !== "unknown") return "identified";
  if (has("gearbox") && (gbKind !== "unknown" || Boolean(s.gearboxCode?.trim()))) return "identified";
  if (has("dmf") && gbKind !== "unknown") return "identified";
  if (has("awd") && s.awd === true) return "identified";
  if (has("hv_battery") && (s.fuel === "hybrid" || s.fuel === "electric")) return "identified";
  void kbHas;
  return null;
}

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** «Pārbaudījām», «PROVIN pārbaudīja» - pārbaude, kuras datos nav. */
const CLAIMED_CHECK_RE = /pārbaudījām|esam\s+pārbaudījuš\p{L}*|PROVIN\s+(?:ir\s+)?pārbaudīj\p{L}*|mūsu\s+pārbaud\p{L}*|mēs\s+pārbaudīj\p{L}*/iu;
const DEALER_CLAIM_RE = /(?:pēc|saskaņā\s+ar)\s+(?:oficiālā\s+)?dīlera\s+dat\p{L}*|dīlera\s+(?:dat|ierakst)\p{L}*\s+(?:ir\s+)?(?:fiksēt|redzam|norādīt)\p{L}*/iu;

function unsupportedClaimReason(sentence: string, s: RiskGroundSignals | null | undefined): string | null {
  if (CLAIMED_CHECK_RE.test(sentence)) return "apgalvota pārbaude, kuras datos nav";
  if (s && s.hasDealerData === false && DEALER_CLAIM_RE.test(sentence)) return "apgalvots dīlera ieraksts, bet dīlera datu nav";
  return null;
}

function bodyHits(component: string, sentence: string): number {
  const set = wordPrefixSet(sentence);
  return prefixes(component).filter((p) => set.has(p)).length;
}

function rebuildHeading(parts: string[]): string {
  const [first, ...rest] = parts;
  const h = rest.length ? `${first} un ${rest.join(" un ")}` : (first ?? "");
  return h.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

function normHeading(h: string): string {
  return h.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Sadaļa ir obligātā kontrolsaraksta / likuma sadaļa (29.12) - to nedrīkst izmest arī citi sargi
 * (piem. noraidītas koda kaites sargs, ja otrs modelis noraidīja «divmasu spararats» kā koda kaiti).
 */
export function isObligatoryRiskHeading(heading: string, s: RiskGroundSignals | null | undefined): boolean {
  if (!s || !heading) return false;
  const ids = riskHeadingComponents(heading);
  if (ids.length === 0) return false;
  if (riskSectionContradiction(heading, "", ids, s, () => false)) return false;
  return riskSectionBasis(heading, ids, { ...s, kbComponents: [], dataText: undefined }, () => false) === "checklist";
}

/**
 * Pamatojuma sargs ar iemesliem. Bez kartes datiem un bez signāliem teksts netiek mainīts.
 */
export function groundRiskSections(text: string, ctx: RiskGroundingContext): RiskGroundingResult {
  const dropped: DroppedRiskSection[] = [];
  if (!text?.trim()) return { text, dropped };
  const signals = ctx.signals ?? null;
  const issues = ctx.codeKnownIssues ?? [];
  if (!signals && issues.length === 0 && (ctx.risks ?? []).length === 0) return { text, dropped };
  const legacy = makeLegacyGroundedPart(ctx);
  const kbText = (signals?.kbComponents ?? []).join(" ");
  const kbHas = (re: RegExp) => re.test(kbText);
  const verifierRan = issues.some((i) => i.verification === "confirmed" || i.verification === "rejected");
  const strongIssues = issues.filter((i) => isStrongKnownIssue(i, verifierRan));
  /** Mezgls pamatots ar 29.12 pamatu (ne tikai koda kaiti) - vājas kaites teikumi par to netiek izgriezti. */
  const groundedBySignals = (phrase: string): boolean =>
    Boolean(signals) && riskSectionBasis(phrase, riskHeadingComponents(phrase), signals!, kbHas) != null;
  const weak = issues.filter((i) => !isStrongKnownIssue(i, verifierRan) && !groundedBySignals(i.component_lv));

  const sections = splitRiskSections(text);
  const out: RiskSection[] = [];
  const pendingUngrounded: Array<{ index: number; section: RiskSection }> = [];
  const seenIds = new Set<RiskComponentId>();
  const seenHeadings = new Set<string>();
  let groundedCount = 0;

  for (const s of sections) {
    if (!s.heading || FIXED_TAIL_HEADING_RE.test(s.heading)) {
      out.push(s);
      continue;
    }
    const ids = riskHeadingComponents(s.heading);
    if (signals) {
      const contradiction = riskSectionContradiction(s.heading, s.body, ids, signals, kbHas);
      // Dīlera ieraksts par šo mezglu ir stiprāks par pretrunu (piem. sajūgs mainīts dīlerī).
      const dealerBacked =
        (ctx.risks ?? []).some((r) => hasDealerEvidence(r) && overlaps(r.component, s.heading!)) ||
        Boolean(ctx.dealerComponents && detectDealerComponents(s.heading).some((c) => ctx.dealerComponents!.has(c)));
      if (contradiction && !dealerBacked) {
        dropped.push({ heading: s.heading, reason: contradiction });
        continue;
      }
      const key = normHeading(s.heading);
      const dupId = ids.length === 1 && DEDUPE_IDS.has(ids[0]!) && seenIds.has(ids[0]!) ? ids[0] : null;
      if (seenHeadings.has(key) || dupId) {
        dropped.push({ heading: s.heading, reason: "dublikāts (tas pats mezgls jau ir citā sadaļā)" });
        continue;
      }
      seenHeadings.add(key);
      for (const id of ids) seenIds.add(id);
    }
    const parts = headingParts(s.heading);
    const legacyGrounded = parts.some(legacy);
    const basis = signals ? riskSectionBasis(s.heading, ids, signals, kbHas) : null;
    if (!legacyGrounded && !basis) {
      if (signals) pendingUngrounded.push({ index: out.length, section: s });
      continue;
    }
    groundedCount++;
    // Virsraksta daļa par vāju kaiti, kas pati nav pamatota -> ārā.
    const partGrounded = (p: string) => legacy(p) || groundedBySignals(p);
    const keptParts = parts.filter((p) => partGrounded(p) || !weak.some((w) => overlaps(w.component_lv, p)));
    const heading = keptParts.length === parts.length || keptParts.length === 0 ? s.heading : rebuildHeading(keptParts);
    // Teikumi par vāju kaiti (bez spēcīgas kaites vārdiem) un nepamatoti apgalvojumi -> ārā.
    const body = s.body
      .split(/\n\s*\n/)
      .map((para) =>
        sentencesOf(para.replace(/\n+/g, " "))
          .filter((x) => {
            const claim = unsupportedClaimReason(x, signals);
            if (claim) {
              dropped.push({ heading: s.heading!, reason: `teikums izmests - ${claim}: «${x.slice(0, 100)}»` });
              return false;
            }
            return !(weak.some((w) => bodyHits(w.component_lv, x) >= 2) && !strongIssues.some((st) => overlaps(st.component_lv, x)));
          })
          .join(" "),
      )
      .filter(Boolean)
      .join("\n\n");
    if (!body.trim()) {
      if (signals) dropped.push({ heading: s.heading, reason: "pēc nepamatoto teikumu izmešanas sadaļa palika tukša" });
      continue;
    }
    out.push({ heading, body, blocks: [`${heading}\n${body}`] });
  }
  if (groundedCount === 0) {
    // Neviena sadaļa nav pamatota (datu nav) - nepamatotās netiek izmestas (izmet tikai pretrunas un dublikātus).
    if (!signals || dropped.length === 0) return { text, dropped: [] };
    const restored = [...out];
    for (const { index, section } of [...pendingUngrounded].reverse()) restored.splice(index, 0, section);
    return { text: joinRiskSections(restored), dropped };
  }
  for (const { section } of pendingUngrounded) {
    dropped.push({ heading: section.heading!, reason: "nav pamata (zināšanu bāze, kontrolsaraksts, pasūtījuma dati vai identificēts agregāts)" });
  }
  return { text: joinRiskSections(out), dropped };
}

/**
 * Izmet sadaļas bez pamata; no pamatotām sadaļām izmet teikumus un virsraksta daļas par vāji pamatotām koda kaitēm.
 * Bez kartes (v1) vai ja neviena sadaļa nav pamatota (datu nav) - teksts netiek mainīts.
 */
export function stripUngroundedRiskSections(text: string, ctx: RiskGroundingContext): string {
  return groundRiskSections(text, ctx).text;
}

/** «pārnesumkārba» -> «ātrumkārba» (visos locījumos, saglabā lielo burtu). */
export function gearboxTermLv(text: string): string {
  return (text ?? "").replace(/(?<![\p{L}])([Pp])ārnesumkārb/gu, (_m, p: string) => (p === "P" ? "Ātrumkārb" : "ātrumkārb"));
}

/** Operatora karogi izmestajām sadaļām / teikumiem. */
export function groundingDropFlags(dropped: readonly DroppedRiskSection[]): string[] {
  return dropped.map((d) => `OPERATORA KAROG: risku sadaļa «${d.heading}» - ${d.reason.startsWith("teikums") ? d.reason : `izmesta: ${d.reason}`}.`);
}

// ---------------------------------------------------------------------------------------------
// Dīlera ieraksts kā datu atradums
// ---------------------------------------------------------------------------------------------

/** «D29 26.01.2018, 128 666 km: …» -> { date, km }. */
export function parseDealerEvidence(ev: string): { date: string; km: string } | null {
  const date = ev.match(/\b(\d{1,2}\.\d{1,2}\.(?:19|20)\d{2})\b/)?.[1];
  if (!date) return null;
  const km = ev.match(/(\d{1,3}(?:[  ]\d{3})+|\d{4,7})\s*km/)?.[1]?.replace(/ /g, " ") ?? "";
  return { date, km };
}

/**
 * 17.12 (2. kārta, BMW DF1): ja kartes riskam ir dīlera ieraksts, bet atbilstošajā sadaļā tas nav minēts -
 * kods pieliek datu atraduma teikumu (bez iekšējā D-ID un bez oriģinālvalodas).
 */
export function ensureDealerEvidenceMentioned(text: string, map: Pick<TechnicalRiskMap, "risks"> | null | undefined): string {
  const risks = (map?.risks ?? []).filter(hasDealerEvidence);
  if (!text?.trim() || risks.length === 0) return text;
  const sections = splitRiskSections(text);
  let changed = false;
  for (const r of risks) {
    const ev = parseDealerEvidence(r.already_done_evidence ?? "");
    if (!ev) continue;
    const s = sections.find((x) => x.heading && !FIXED_TAIL_HEADING_RE.test(x.heading) && overlaps(r.component, x.heading));
    if (!s) continue;
    const kmDigits = ev.km.replace(/\D/g, "");
    const bodyDigits = s.body.replace(/[\s ]/g, "");
    if (bodyDigits.includes(ev.date) || (kmDigits && bodyDigits.includes(kmDigits)) || /dīlera\s+dat/iu.test(s.body)) continue;
    const sentence = `Pēc dīlera datiem ${ev.date}${ev.km ? ` ar nobraukumu ${ev.km} km` : ""} pie šī mezgla jau veikts darbs.`;
    s.body = `${s.body.trim()} ${sentence}`.trim();
    s.blocks = [`${s.heading}\n${s.body}`];
    changed = true;
  }
  return changed ? joinRiskSections(sections) : text;
}

/** Dīlera datos fiksēto mezglu kopa (pamatojumam). */
export function dealerComponentSet(rows: ReadonlyArray<{ components: readonly DealerComponentId[] }>): Set<DealerComponentId> {
  return new Set(rows.flatMap((r) => r.components));
}
