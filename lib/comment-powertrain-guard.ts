/**
 * Dzinēja / degvielas patiesība komentāriem.
 * OE VIN Lookup (ja ielādēts) ir avots; citādi dīlera lauki, tad CSDD.
 * Tekstu, kas runā pretī ielādētajai degvielai / kodam, nedrīkst atstāt.
 */
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { splitIntoSentences } from "@/lib/lv-sentences";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { extractVehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";
import { emptyOneautoIngest, type AutoRecordsOneautoIngest } from "@/lib/oneauto-to-auto-records";
import type { FactCheckFlag } from "@/lib/unit-facts/types";

export type PowertrainFuelKind = "petrol" | "diesel" | "electric" | "hybrid" | "lpg" | "unknown";

export type LoadedPowertrainIdentity = {
  engineCode: string;
  fuelKind: PowertrainFuelKind;
  fuelRaw: string;
  source: "oe_vin_lookup" | "dealer" | "csdd" | "unknown";
};

export type GeneratedAgainstPowertrain = {
  engineCode: string;
  fuelKind: PowertrainFuelKind;
};

const DIESEL_FUEL_RE =
  /\b(?:dīze[lļ](?:is|degviela|degvielu|degvielas)?|dizel(?:is)?|diesel|tdi|cdi|hdi|crdi)\b/i;
const PETROL_FUEL_RE =
  /\b(?:benzīn(?:s|a|u|am)?|benzin|petrol|gasoline|otto|tfsi|tsi|gdi|mpi|fsi)\b/i;
const ELECTRIC_FUEL_RE = /\b(?:elektro|electric|bev|ev)\b/i;
const HYBRID_FUEL_RE = /\b(?:hibrīd|hybrid|phev|mhev|mild\s*hybrid)\b/i;
const LPG_FUEL_RE = /\b(?:lpg|gāze|autogāz|cng)\b/i;
const DIESEL_ONLY_KIT_RE =
  /\b(?:dpf|fap|adblue|ad\s*blue|scr|egr\s+dzesēt|common[\s-]?rail|pd\s+sprausl|sodi[\s-]?caurules)\b/i;
const ENGINE_CODE_RE = /\b(?:OM\d{3}(?:\.\d{2,3})?|[A-Z]{2,4}\d{2,4}[A-Z]{0,3})\b/g;
const ENGINE_CODE_FALSE_POSITIVE = new Set([
  "EURO",
  "CSDD",
  "LTAB",
  "AUTO",
  "AUDI",
  "BMW",
  "TDI",
  "TFSI",
  "TSI",
  "FSI",
  "GDI",
  "CDI",
  "HDI",
  "CRDI",
  "DPF",
  "EGR",
  "OEM",
  "VIN",
  "PROVIN",
  "IRISS",
]);

export function classifyFuelKind(raw: string): PowertrainFuelKind {
  const t = raw.trim().toLowerCase();
  if (!t) return "unknown";
  if (ELECTRIC_FUEL_RE.test(t) && !HYBRID_FUEL_RE.test(t) && !PETROL_FUEL_RE.test(t) && !DIESEL_FUEL_RE.test(t)) {
    return "electric";
  }
  if (HYBRID_FUEL_RE.test(t)) return "hybrid";
  if (LPG_FUEL_RE.test(t) && !PETROL_FUEL_RE.test(t) && !DIESEL_FUEL_RE.test(t)) return "lpg";
  if (DIESEL_FUEL_RE.test(t) && !PETROL_FUEL_RE.test(t)) return "diesel";
  if (PETROL_FUEL_RE.test(t) && !DIESEL_FUEL_RE.test(t)) return "petrol";
  if (DIESEL_FUEL_RE.test(t)) return "diesel";
  if (PETROL_FUEL_RE.test(t)) return "petrol";
  return "unknown";
}

export function powertrainIdentityKey(identity: Pick<LoadedPowertrainIdentity, "engineCode" | "fuelKind">): string {
  return `${identity.engineCode}|${identity.fuelKind}`;
}

export function parseGeneratedAgainstPowertrain(raw: unknown): GeneratedAgainstPowertrain | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const engineCode = typeof o.engineCode === "string" ? o.engineCode.trim().toUpperCase().slice(0, 24) : "";
  const fuelKind = classifyFuelKind(typeof o.fuelKind === "string" ? o.fuelKind : "");
  if (!engineCode && fuelKind === "unknown") return undefined;
  return { engineCode, fuelKind };
}

function oeVinLookupLoaded(ingest: AutoRecordsOneautoIngest | null | undefined): boolean {
  return ingest?.results.oe_vin_lookup?.ok === true;
}

export function extractLoadedPowertrainIdentity(
  sourceBlocks: WorkspaceSourceBlocks,
  opts?: { vin?: string | null },
): LoadedPowertrainIdentity {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const fp = extractVehicleReportFingerprint(blocks, { vin: opts?.vin });
  const lookup = oeVinLookupLoaded(blocks.auto_records.oneautoIngest);
  const source: LoadedPowertrainIdentity["source"] = lookup
    ? "oe_vin_lookup"
    : fp.engineCode || fp.fuelType
      ? fp.engineCode
        ? "dealer"
        : "csdd"
      : "unknown";
  return {
    engineCode: fp.engineCode,
    fuelKind: classifyFuelKind(fp.fuelType),
    fuelRaw: fp.fuelType,
    source,
  };
}

/**
 * j26: kārbu un platformu kodi nav dzinēja kodi (VW DQ400E / DQ200 / DL501 kārbas,
 * EA211 / EA888 / EA189 dzinēju saimes, MQB / PQ35 / MLB platformas, ZF 8HP u.c.).
 */
const NON_ENGINE_CODE_RE =
  /^(?:DQ\d{3}\w*|DL\d{3}\w*|DSG\w*|EA\d{3}\w*|MQB\w*|PQ\d{2}\w*|MLB\w*|MEB\w*|HP\d{2}\w*|AL\d{3}\w*|AW\d{2}\w*|NAG\d\w*|TF\d{2}\w*|JF\d{3}\w*|AF\d{2}\w*|MT\d{2}\w*|DCT\d{2,3}\w*|EURO\d+\w*|KW\d+|PS\d+|ZS\d+|HP\d+|CM\d+)$/;
/** Dzinēja kodu salīdzina tikai teikumos, kas runā par dzinēju / motoru. */
const ENGINE_SENTENCE_RE = /dzinēj|motor|engine/i;

function mentionedEngineCodes(text: string): string[] {
  const out = new Set<string>();
  for (const sentence of splitSentences(text)) {
    if (!ENGINE_SENTENCE_RE.test(sentence)) continue;
    const matches = sentence.toUpperCase().match(ENGINE_CODE_RE) ?? [];
    for (const raw of matches) {
      const t = raw.replace(/[.,;:]+$/, "");
      if (t.length < 4 || ENGINE_CODE_FALSE_POSITIVE.has(t) || NON_ENGINE_CODE_RE.test(t) || /^\d+$/.test(t)) continue;
      out.add(t);
    }
  }
  return [...out];
}

function firstMatchingSentence(sentences: string[], re: RegExp): string {
  return sentences.find((s) => re.test(s)) ?? sentences[0] ?? "";
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function compactCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * 24.11: ielādētais lauks bieži ir garš (piem. «(10 DY3M 4074562) DIESEL DW10FE FAP 90KW»).
 * Teksta kods sakrīt, ja tas ir kāds no vērtības tokeniem, tā saimes prefikss (DW10 pret DW10FE)
 * vai vērtības apakšvirkne bez atstarpēm / punktiem (OM651.913 pret «OM 651 913»).
 */
/**
 * 24.11 (audits): vai ielādētais lauks vispār satur dzinēja kodu. «TDCI», «2.0L H4», modeļa nosaukums - nav kods,
 * tad teksta kodu nav ar ko salīdzināt (nav pretruna).
 */
export function loadedEngineFieldHasCode(loaded: string): boolean {
  const u = (loaded ?? "").toUpperCase();
  if (/(?<![\d.])\d{3}[.\s]\d{3}(?!\d)/.test(u)) return true; // 651.950 / 654 920
  return u.split(/[^A-Z0-9]+/).some((t) => {
    if (t.length < 3) return false;
    // VW/Audi burtu kodi (CUKB, CAGA) ir kodi; mārketinga nosaukumi (TDCI, TSI, DIESEL) - nav.
    if (/^[A-Z]{3,4}$/.test(t)) return !MARKETING_ENGINE_WORDS.has(t) && !ENGINE_CODE_FALSE_POSITIVE.has(t);
    return /[A-Z]/.test(t) && /\d/.test(t) && !NON_ENGINE_CODE_RE.test(t) && !/^(?:EURO|KW|PS|HP|ZS|CM)\d+$/.test(t);
  });
}

const MARKETING_ENGINE_WORDS = new Set([
  "TDCI", "TDI", "TSI", "TFSI", "FSI", "CDI", "HDI", "CRDI", "GDI", "MPI", "DCI", "JTD", "JTDM", "VTEC", "MHEV", "PHEV",
  "HEV", "BEV", "EV", "LPG", "CNG", "AUTO", "BENZ", "GAS", "TURBO", "BLUE", "ECO", "SDI", "DTI", "CRD", "DPF", "FAP",
]);

/** Mercedes saimes kods: «OM 654.920» / «654.920» / «M651 R4-DIESEL» / «OM654» → 3 cipari. */
function mercedesFamilyDigits(raw: string): string[] {
  const u = (raw ?? "").toUpperCase();
  const out = new Set<string>();
  for (const m of u.matchAll(/(?<![A-Z0-9])O?M\s?(\d{3})(?!\d)/g)) out.add(m[1]!);
  for (const m of u.matchAll(/(?<![\d.])(\d{3})[.\s]\d{3}(?!\d)/g)) out.add(m[1]!);
  return [...out];
}

export function engineCodeMatchesLoaded(mentioned: string, loaded: string): boolean {
  const m = compactCode(mentioned);
  const full = compactCode(loaded);
  if (!m || !full) return false;
  if (m === full || full.includes(m)) return true;
  // Ielādētajā laukā nav koda (TDCI u.c.) - nav ar ko salīdzināt.
  if (!loadedEngineFieldHasCode(loaded)) return true;
  // Mercedes: OM654 = «OM 654.920» = «654.920» (saime pēc 3 cipariem).
  const mFam = /^O?M\d{3}/.test(m) ? mercedesFamilyDigits(mentioned) : [];
  if (mFam.length > 0 && mercedesFamilyDigits(loaded).some((d) => mFam.includes(d))) return true;
  const tokens = loaded
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((t) => t.length >= 3 && /[A-Z]/.test(t) && /\d/.test(t));
  return tokens.some((t) => t === m || (m.length >= 4 && t.startsWith(m)) || (t.length >= 4 && m.startsWith(t)));
}

export type PowertrainContradiction = {
  id: "powertrain_fuel" | "powertrain_engine";
  message: string;
  sentence: string;
};

export function findPowertrainContradictions(
  text: string,
  identity: LoadedPowertrainIdentity,
): PowertrainContradiction[] {
  const plain = adminRichHtmlToPlainText(text).replace(/\s+/g, " ").trim();
  if (!plain) return [];
  const sentences = splitSentences(plain);
  const out: PowertrainContradiction[] = [];

  if (identity.fuelKind === "petrol") {
    if (DIESEL_FUEL_RE.test(plain)) {
      out.push({
        id: "powertrain_fuel",
        message: `Ielādētā degviela ir benzīns${identity.fuelRaw ? ` (${identity.fuelRaw})` : ""}, teksts saka dīzeli.`,
        sentence: firstMatchingSentence(sentences, DIESEL_FUEL_RE),
      });
    } else if (DIESEL_ONLY_KIT_RE.test(plain) && !/\bbez\s+(?:dpf|fap|adblue|scr)\b/i.test(plain)) {
      out.push({
        id: "powertrain_fuel",
        message: "Ielādētā degviela ir benzīns, teksts min dīzeļa mezglus (DPF / AdBlue / common-rail).",
        sentence: firstMatchingSentence(sentences, DIESEL_ONLY_KIT_RE),
      });
    }
  }
  if (identity.fuelKind === "diesel" && PETROL_FUEL_RE.test(plain) && !DIESEL_FUEL_RE.test(plain)) {
    out.push({
      id: "powertrain_fuel",
      message: `Ielādētā degviela ir dīzelis${identity.fuelRaw ? ` (${identity.fuelRaw})` : ""}, teksts saka benzīnu.`,
      sentence: firstMatchingSentence(sentences, PETROL_FUEL_RE),
    });
  }

  if (identity.engineCode) {
    const mentioned = mentionedEngineCodes(plain).filter((c) => !engineCodeMatchesLoaded(c, identity.engineCode));
    if (mentioned.length > 0) {
      out.push({
        id: "powertrain_engine",
        message: `Ielādētais dzinēja kods ir ${identity.engineCode}, teksts nosauc ${mentioned.join(", ")}.`,
        sentence:
          sentences.find((s) => mentioned.some((c) => s.toUpperCase().includes(c))) ?? sentences[0] ?? identity.engineCode,
      });
    }
  }
  return out;
}

/** Īss neitrāls teksts avotam bez ierakstiem (provin-style-canon: «Šajā avotā ierakstu nav.»). */
export const EMPTY_SOURCE_COMMENT_LV = "Šajā avotā ierakstu nav.";

/**
 * 05.12 (Nils): pēc otrā mēģinājuma komentārs joprojām runā pretī dzinēja datiem - kļūmes vietā izmetam pretrunīgos
 * teikumus. Ja nekas nepaliek un avota dati paši saka «ierakstu nav» - īss neitrāls teksts. Citādi null (kļūda kā līdz šim).
 */
export function salvageCommentAfterPowertrainContradiction(
  text: string,
  identity: LoadedPowertrainIdentity,
  sourceDataText: string,
): string | null {
  const kept = splitIntoSentences(text)
    .filter((s) => s.trim() && !commentContradictsPowertrain(s, identity))
    .join(" ")
    .trim();
  if (kept) return kept;
  if (/ierakstu\s+nav|nav\s+pieejam|nav\s+datu|no\s+records/i.test(sourceDataText)) return EMPTY_SOURCE_COMMENT_LV;
  return null;
}

export function commentContradictsPowertrain(text: string, identity: LoadedPowertrainIdentity): boolean {
  return findPowertrainContradictions(text, identity).length > 0;
}

export function powertrainContradictionsToFlags(hits: readonly PowertrainContradiction[]): FactCheckFlag[] {
  return hits.map((hit) => ({
    id: hit.id,
    level: "E",
    kind: hit.id === "powertrain_fuel" ? "powertrain_fuel" : "powertrain_engine",
    message: hit.message,
    sentence: hit.sentence,
  }));
}

export function generatedAgainstIsStale(
  generated: GeneratedAgainstPowertrain | null | undefined,
  current: LoadedPowertrainIdentity,
): boolean {
  if (!generated) return false;
  if (
    current.engineCode &&
    generated.engineCode &&
    // Zīmogs glabā tikai pirmās 24 rakstzīmes (parseGeneratedAgainstPowertrain).
    compactCode(current.engineCode.trim().slice(0, 24)) !== compactCode(generated.engineCode)
  ) {
    return true;
  }
  if (
    current.fuelKind !== "unknown" &&
    generated.fuelKind !== "unknown" &&
    current.fuelKind !== generated.fuelKind
  ) {
    return true;
  }
  return false;
}

/** Lauki, kuru paziņojumu „Dzinēja vai degvielas dati ir mainīti” pārbauda. */
export type PowertrainCommentField = "technical_risks" | "summary" | "dealer_comment";

export function commentsNeedPowertrainRegenerate(args: {
  sourceBlocks: WorkspaceSourceBlocks;
  /** Vecais ceļš: teksti bez lauka (zīmogs - kopīgais). */
  commentTexts?: readonly string[];
  /** j26: teksti ar lauku - katram laukam savs zīmogs. */
  comments?: ReadonlyArray<{ field: PowertrainCommentField; text: string }>;
  vin?: string | null;
}): boolean {
  const identity = extractLoadedPowertrainIdentity(args.sourceBlocks, { vin: args.vin });
  const ingest = mergeSourceBlocksWithDefaults(args.sourceBlocks).auto_records.oneautoIngest;
  const globalStamp = parseGeneratedAgainstPowertrain(ingest?.generatedAgainst);
  const items: Array<{ field: PowertrainCommentField | null; text: string }> = [
    ...(args.commentTexts ?? []).map((text) => ({ field: null, text })),
    ...(args.comments ?? []),
  ]
    .map((c) => ({ field: c.field, text: adminRichHtmlToPlainText(c.text).trim() }))
    .filter((c) => c.text);
  if (items.length === 0) return false;
  if (items.some((c) => commentContradictsPowertrain(c.text, identity))) return true;
  return items.some((c) => {
    const own = c.field ? parseGeneratedAgainstPowertrain(ingest?.generatedAgainstByField?.[c.field]) : undefined;
    return generatedAgainstIsStale(own ?? globalStamp, identity);
  });
}

export const POWERTRAIN_REGENERATE_PROMPT_LV =
  "Dzinēja vai degvielas dati ir mainīti. Ģenerē komentāru no jauna, lai teksts nesakrīt ar ielādētajiem laukiem.";

export function powertrainIdentityPromptBlock(identity: LoadedPowertrainIdentity): string {
  if (identity.fuelKind === "unknown" && !identity.engineCode) return "";
  const fuelLabel =
    identity.fuelKind === "petrol"
      ? "benzīns (ne dīzelis)"
      : identity.fuelKind === "diesel"
        ? "dīzelis (ne benzīns)"
        : identity.fuelRaw || identity.fuelKind;
  const source =
    identity.source === "oe_vin_lookup"
      ? "OE VIN Lookup (avots)"
      : identity.source === "dealer"
        ? "oficiālā dīlera lauki"
        : "CSDD";
  return [
    "IELĀDĒTĀ AGREGĀTU PATIESĪBA (nerunā pretī):",
    identity.engineCode && `- Dzinēja kods: ${identity.engineCode}`,
    identity.fuelKind !== "unknown" && `- Degviela: ${fuelLabel}`,
    `- Avots: ${source}`,
    "Ja teksts saka citu degvielu vai citu motora kodu, tas ir kļūda.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function toGeneratedAgainst(identity: LoadedPowertrainIdentity): GeneratedAgainstPowertrain {
  return { engineCode: identity.engineCode, fuelKind: identity.fuelKind };
}

/**
 * Zīmogs pēc ✨: ar `field` - tikai šim laukam (j26), bez - kopīgais (vecais ceļš, tehniskie riski).
 * Paziņojums pazūd, kad visi aizpildītie lauki ir ģenerēti pret pašreizējo identitāti.
 */
export function stampGeneratedAgainstOnBlocks(
  sourceBlocks: WorkspaceSourceBlocks,
  vin?: string | null,
  field?: PowertrainCommentField,
): WorkspaceSourceBlocks {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const identity = extractLoadedPowertrainIdentity(blocks, { vin });
  const prev = blocks.auto_records.oneautoIngest ?? emptyOneautoIngest();
  const stamp = toGeneratedAgainst(identity);
  return {
    ...blocks,
    auto_records: {
      ...blocks.auto_records,
      oneautoIngest: field
        ? { ...prev, generatedAgainstByField: { ...prev.generatedAgainstByField, [field]: stamp } }
        : { ...prev, generatedAgainst: stamp },
    },
  };
}

/** j26: dīlera komentāra ✨ - zīmogs tikai `auto_records` / `comments` laukam. */
export function stampDealerCommentBlock<T>(
  blockKey: string,
  targetField: string | undefined,
  nextBlock: T,
  sourceBlocks: WorkspaceSourceBlocks,
  vin?: string | null,
): T {
  if (blockKey !== "auto_records" || (targetField ?? "comments") !== "comments") return nextBlock;
  const stamped = stampGeneratedAgainstOnBlocks(
    { ...sourceBlocks, auto_records: nextBlock } as WorkspaceSourceBlocks,
    vin,
    "dealer_comment",
  );
  return stamped.auto_records as T;
}
