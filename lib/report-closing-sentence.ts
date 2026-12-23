/**
 * Atskaites «3. Kopsavilkums» SECINĀJUMA teikums (Nils 01.12 lēmums A; 17.12 Golf etalons).
 *
 * Pieci scenāriji no labākā līdz sliktākajam. Teikums apraksta TIKAI konstatēto:
 * bez «iesakām / neiesakām», bez pirkt/nepirkt verdikta un bez avotu skaita
 * (25.11: PROVIN dod ieteikumus, lēmumu pieņem klients).
 *
 * Scenāriju izvēlas deterministiski no kanoniskajiem faktiem (nevis AI), AI to saņem uzvednē.
 * 17.12 (Nils): teikums ir kopsavilkuma PIRMĀ rindkopa (secinājums pirmais); beigu rindkopu
 * «Kopsavilkums: …» kods vairs NEpievieno - tā tiek izņemta, ja modelis to uzrakstījis.
 */
import { lvCount } from "@/lib/lv-plural";

export type ReportClosingScenario =
  | "clear"
  | "clear_with_recommendations"
  | "check_in_person"
  | "data_inconsistency"
  | "serious";

/** Secība no labākā līdz sliktākajam. */
export const REPORT_CLOSING_SCENARIOS: readonly ReportClosingScenario[] = [
  "clear",
  "clear_with_recommendations",
  "check_in_person",
  "data_inconsistency",
  "serious",
];

export const REPORT_CLOSING_PREFIX = "Kopsavilkums:";

/**
 * Fiksētie secinājuma teksti - kopsavilkuma 1. rindkopa (izņemot «serious», kam iemesls tiek ielikts pēc faktiem).
 * 17.12 (reālais tests): bez ievada «pirms lēmuma par automašīnas iegādi …»; «būtiski šķēršļi automašīnas iegādei
 * netika konstatēti» privātajam paliek (Nils 07.12), B2B - bez pirkuma ietvara (`REPORT_CLOSING_TEXT_B2B`).
 */
export const REPORT_CLOSING_TEXT: Record<Exclude<ReportClosingScenario, "serious">, string> = {
  clear: "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
  clear_with_recommendations:
    "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti, bet ir punkti, ko vērts pārbaudīt.",
  check_in_person: "Datos ir punkti, kas jāpārbauda klātienē vai servisā.",
  data_inconsistency: "Datos konstatētas būtiskas neatbilstības, kas jānoskaidro.",
};

/** 17.12: B2B (auto tirgotājs) - bez pirkuma ietvara. */
export const REPORT_CLOSING_TEXT_B2B: Record<Exclude<ReportClosingScenario, "serious">, string> = {
  ...REPORT_CLOSING_TEXT,
  clear: "Datos būtiski trūkumi netika konstatēti.",
  clear_with_recommendations: "Datos būtiski trūkumi netika konstatēti, bet ir punkti, ko vērts pārbaudīt.",
};

export type ReportClosingVariant = "B2B" | "PRIVĀTS";

/** Secinājuma teksti (tas pats, skaidrāks nosaukums). */
export const REPORT_OPENING_TEXT = REPORT_CLOSING_TEXT;

/** Deterministiskie signāli no kanoniskās faktu lapas. */
export type ReportClosingSignals = {
  /** Nobraukuma samazinājumi, kas NAV neliels kritums starp dažādu valstu reģistriem. */
  rollbackCount: number;
  /** Neliels kritums starp dažādu valstu reģistriem (iespējama korekcija vai datu neatbilstība). */
  cautiousDropCount: number;
  odometerAnomaly: boolean;
  carverticalMileageWarning: boolean;
  /** Sludinājuma km zem iepriekš fiksētā rādījuma. */
  listingBelowRecordedCount: number;
  /** Reģistru ierobežojumi / aizliegumi / izņemšana no uzskaites. */
  registryRestrictionCount: number;
  totalLoss: boolean;
  /** Apvienotie bojājumu notikumi (kopsavilkuma kartīte). */
  reportIncidentCount: number;
  /** Visi bojājumu ieraksti, arī bez summas (izsoles, reģistri). */
  damageEvidenceCount: number;
  /** Viens rādījums ārpus secības (ievades kļūda). */
  suspectedEntryErrorCount: number;
  /** Automātiskie atskaites brīdinājumi (TA, cietās daļiņas, ilgi pārdošanā u.c.). */
  alertCount: number;
  /** Dīlera datos stikla / virsbūves remonts. */
  dealerBodyWork: boolean;
  /**
   * 17.12 (Golf etalons): visi bojājumu ieraksti ir veci (≥ 5 g.) un pēc rakstura kosmētiski (bamperis, lukturis,
   * spārns, diapazona augšējā robeža ≤ 2 500 €) - nav iemesls «jāpārbauda klātienē».
   */
  oldCosmeticDamageOnly?: boolean;
  /** 17.12 (Vivaro): izolēti zemi rādījumi (secība atgriežas iepriekšējā līknē) - punkts, ko vērts pārbaudīt. */
  isolatedLowReadingCount?: number;
  /**
   * 17.12 (5. kārta, BMW/Vivaro): neskaidras odometra anomālijas (izolēts zems rādījums VAI kritums, kas nav
   * «rollback» sarakstā) - NE «būtiski šķēršļi … netika konstatēti»; secinājums «Datos ir N punkti, kas jāpārbauda: …».
   */
  odometerLowReadings?: ReadonlyArray<{ date: string; km?: number }>;
  /** 17.12 (2. kārta, BMW): pirmais īstais nobraukuma kritums - secinājumā nosauc KO dati rāda. */
  rollbackDetail?: { fromKm: number; toKm: number; fromCountry?: string; toCountry?: string } | null;
};

export const EMPTY_REPORT_CLOSING_SIGNALS: ReportClosingSignals = {
  rollbackCount: 0,
  cautiousDropCount: 0,
  odometerAnomaly: false,
  carverticalMileageWarning: false,
  listingBelowRecordedCount: 0,
  registryRestrictionCount: 0,
  totalLoss: false,
  reportIncidentCount: 0,
  damageEvidenceCount: 0,
  suspectedEntryErrorCount: 0,
  alertCount: 0,
  dealerBodyWork: false,
};

/**
 * Scenārija izvēle (pirmais atbilstošais no sliktākā):
 * 5 serious - nobraukuma samazinājums vai pilnīgs zaudējums;
 * 4 data_inconsistency - neliels kritums starp valstu reģistriem, odometra anomālija,
 *   CarVertical nobraukuma brīdinājums, sludinājuma km zem fiksētā, reģistra ierobežojumi;
 * 3 check_in_person - 2+ bojājumu notikumi vai ieraksti (izņemot vecus kosmētiskus, 17.12);
 * 2 clear_with_recommendations - 1 bojājumu ieraksts, ievades kļūda, automātisks brīdinājums,
 *   dīlera virsbūves / stikla remonts;
 * 1 clear - nekā no minētā.
 */
export function selectReportClosingScenario(s: ReportClosingSignals): ReportClosingScenario {
  if (s.rollbackCount > 0 || s.totalLoss) return "serious";
  if (
    s.cautiousDropCount > 0 ||
    s.odometerAnomaly ||
    s.carverticalMileageWarning ||
    s.listingBelowRecordedCount > 0 ||
    s.registryRestrictionCount > 0
  ) {
    return "data_inconsistency";
  }
  const damage = s.oldCosmeticDamageOnly ? 0 : Math.max(s.reportIncidentCount, s.damageEvidenceCount);
  // 17.12 (5. kārta): neskaidra odometra anomālija nav «būtiski šķēršļi netika konstatēti».
  if (damage >= 2 || (s.odometerLowReadings?.length ?? 0) > 0 || (s.isolatedLowReadingCount ?? 0) > 0) {
    return "check_in_person";
  }
  if (
    damage === 1 ||
    s.suspectedEntryErrorCount > 0 ||
    s.alertCount > 0 ||
    s.dealerBodyWork
  ) {
    return "clear_with_recommendations";
  }
  return "clear";
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function locativeLv(country: string): string {
  const c = country.trim();
  if (/[^\s]a$/u.test(c)) return `${c.slice(0, -1)}ā`;
  if (/[^\s]e$/u.test(c)) return `${c.slice(0, -1)}ē`;
  return c;
}

/** «nobraukuma samazinājums pēc ievešanas Latvijā (230 000 -> 215 078 km)». */
function rollbackPhrase(s: ReportClosingSignals): string {
  const d = s.rollbackDetail;
  if (!d) return "nobraukuma samazinājums";
  const cross = d.fromCountry && d.toCountry && d.fromCountry !== d.toCountry;
  return `nobraukuma samazinājums${cross ? ` pēc ievešanas ${locativeLv(d.toCountry!)}` : ""} (${fmtKm(d.fromKm)} -> ${fmtKm(d.toKm)} km)`;
}

/** Pārējie būtiskie punkti (secinājuma otrā daļa); tukšs - citu būtisku trūkumu datos nav. */
function otherSignificant(s: ReportClosingSignals): string[] {
  const out: string[] = [];
  const damage = s.oldCosmeticDamageOnly ? 0 : Math.max(s.reportIncidentCount, s.damageEvidenceCount);
  if (damage >= 2) out.push(s.reportIncidentCount >= 2 ? lvCount(s.reportIncidentCount, "bojājuma ieraksts", "bojājumu ieraksti") : "vairāki bojājumu ieraksti");
  if (s.registryRestrictionCount > 0) out.push("reģistra ierobežojumi");
  if (s.listingBelowRecordedCount > 0) out.push("sludinājuma nobraukums zem fiksētā");
  return out;
}

const COUNT_WORD_LV: Record<number, string> = { 2: "divi", 3: "trīs", 4: "četri", 5: "pieci" };

/**
 * 17.12 (5. kārta): konkrētie pārbaudes punkti «check_in_person» secinājumam (odometra anomālija ar datumu, bojājumi).
 * Tukšs - lieto fiksēto tekstu.
 */
export function reportCheckPoints(s: ReportClosingSignals): string[] {
  const out: string[] = [];
  const lows = s.odometerLowReadings ?? [];
  if (lows.length > 0) {
    const dates = [...new Set(lows.map((l) => l.date.trim()).filter(Boolean))];
    out.push(`odometra rādījumu anomālija${dates.length > 0 ? ` (${dates.join(", ")})` : ""}`);
  }
  const damage = s.oldCosmeticDamageOnly ? 0 : Math.max(s.reportIncidentCount, s.damageEvidenceCount);
  if (damage >= 2) out.push(s.reportIncidentCount >= 2 ? lvCount(s.reportIncidentCount, "bojājuma ieraksts", "bojājumu ieraksti") : "vairāki bojājumu ieraksti");
  else if (damage === 1 && out.length > 0) out.push("bojājumu ieraksts");
  if (s.dealerBodyWork && out.length > 0) out.push("dīlera virsbūves vai stikla remonts");
  return out;
}

/** «Datos ir divi punkti, kas jāpārbauda: …» / «Datos ir punkts, kas jāpārbauda: …». */
export function reportCheckPointsSentence(points: readonly string[]): string {
  const n = points.length;
  const head = n === 1 ? "Datos ir punkts, kas jāpārbauda" : `Datos ir ${COUNT_WORD_LV[n] ?? String(n)} punkti, kas jāpārbauda`;
  return `${head}: ${points.join("; ")}.`;
}

/** Gala teikums konkrētajam scenārijam. */
export function reportClosingSentence(
  scenario: ReportClosingScenario,
  s: ReportClosingSignals,
  variant: ReportClosingVariant = "PRIVĀTS",
): string {
  if (scenario === "check_in_person") {
    const points = reportCheckPoints(s);
    if (points.length > 0) return reportCheckPointsSentence(points);
  }
  if (scenario !== "serious") return (variant === "B2B" ? REPORT_CLOSING_TEXT_B2B : REPORT_CLOSING_TEXT)[scenario];
  // 17.12 (2. kārta): secinājums pasaka, KO dati rāda - bez tukšā «visi apstākļi rūpīgi jāizvērtē».
  const rollback = s.rollbackCount > 0;
  const main =
    rollback && s.totalLoss
      ? `Datos fiksēti ${rollbackPhrase(s)} un pilnīgs zaudējums`
      : s.totalLoss
        ? "Datos fiksēts pilnīgs zaudējums"
        : `Datos fiksēts ${rollbackPhrase(s)}`;
  const others = otherSignificant(s);
  return others.length > 0 ? `${main}; ir arī ${others.join(", ")}.` : `${main}, citu būtisku trūkumu datos nav.`;
}

export type ReportClosing = { scenario: ReportClosingScenario; sentence: string };

export function resolveReportClosing(s: ReportClosingSignals, variant: ReportClosingVariant = "PRIVĀTS"): ReportClosing {
  const scenario = selectReportClosingScenario(s);
  return { scenario, sentence: reportClosingSentence(scenario, s, variant) };
}

/** Uzvednes bloks «3. Kopsavilkums» AI: secinājuma teikums ir 1. rindkopa, pārējais tam nedrīkst runāt pretī. */
export function reportClosingPromptBlock(closing: ReportClosing): string {
  const hint =
    closing.scenario === "clear"
      ? "Datos nav punktu, kas prasa pārbaudi klātienē - bojājumu teikums un pārējais teksts to nedrīkst apgalvot."
      : closing.scenario === "clear_with_recommendations"
        ? "Secinājums piemin „punktus, ko vērts pārbaudīt” - tekstā tie jānosauc (no faktiem, ne vispārīgi padomi)."
        : "Secinājums prasa pārbaudi - 2. rindkopā vai bojājumu teikumā nosauc konkrētos punktus ar skaitļiem.";
  return [
    "SECINĀJUMA TEIKUMS (kopsavilkuma 1. rindkopa; sistēma to ieliek burtiski):",
    `„${closing.sentence}”`,
    "- Sāc tekstu ar šo teikumu vai izlaid to (sistēma to ieliek pati); savu secinājumu ar citiem vārdiem NERAKSTI.",
    "- Teksta beigās NEKAD neraksti noslēgumu vai rindu, kas sākas ar „Kopsavilkums:”.",
    "- Pārējais teksts nedrīkst runāt pretī šim teikumam.",
    `- ${hint}`,
  ].join("\n");
}

const CLOSING_PARAGRAPH_RE = /^\s*Kopsavilkums\s*:/i;
const HEADING_ONLY_LINE_RE = /^\s*(?:Fakti|Rekomendācija|Mūsu ieteikums|Secinājums)\s*:?\s*$/i;
/** Modeļa paša secinājums ar citiem vārdiem pirmajā teikumā (bez skaitļiem - fakts ar skaitļiem paliek) - aizstāj ar kanonisko. */
const OPENING_LIKE_RE =
  /^(?:Izvērtējot pieejamos datus|Datos\s+(?:būtisk|nav\s+būtisk|ir\s+punkti|konstatēt|fiksēt)|Pēc pieejamajiem datiem,?\s+būtisk|Pirms\s+lēmuma\s+par)/i;
/** Koda secinājums «Datos ir N punkti, kas jāpārbauda: …» (ar skaitļiem / datumiem). */
const CHECK_POINTS_RE = /^Datos ir (?:\d+ |divi |trīs |četri |pieci )?punkt\p{L}*, kas jāpārbauda/iu;
/** Visi fiksētie secinājumi - otrreiz tekstā nedrīkst parādīties (17.12: «būtiski šķēršļi…» 2x). */
const ALL_OPENINGS_NORM = new Set(
  [...Object.values(REPORT_CLOSING_TEXT), ...Object.values(REPORT_CLOSING_TEXT_B2B)].map((x) =>
    x.replace(/\s+/g, " ").replace(/[.!\s]+$/u, "").trim().toLowerCase(),
  ),
);

function isOpeningSentence(sent: string, opening: string): boolean {
  const n = normSentence(sent);
  if (!n) return false;
  if (n === normSentence(opening) || ALL_OPENINGS_NORM.has(n) || CHECK_POINTS_RE.test(sent.trim())) return true;
  // «… netika konstatēti, bet ir punkti …» ar citu nobeigumu
  return /^izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti/.test(n);
}

function sentencesSplit(p: string): string[] {
  return p
    .split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

function normSentence(s: string): string {
  return s.replace(/\s+/g, " ").replace(/[.!\s]+$/u, "").trim().toLowerCase();
}

/** Pirmais teikums (līdz punktam, kam seko atstarpe un lielais burts / rindas beigas). */
function splitFirstSentence(p: string): [string, string] {
  const m = p.match(/^([\s\S]*?[.!?])(?:\s+(?=[\p{Lu}\d„"])|\s*$)/u);
  if (!m) return [p.trim(), ""];
  return [m[1]!.trim(), p.slice(m[0].length).trim()];
}

/**
 * 17.12 (Nils): secinājuma teikums ir 1. rindkopa; beigu «Kopsavilkums: …» rindkopu izņem
 * (arī vecā formāta), virsrakstu rindas «Fakti» / «Rekomendācija» izņem. Idempotents.
 * Teksts - rindkopas, atdalītas ar tukšu rindu.
 */
export function applyReportOpeningSentence(text: string, sentence: string): string {
  const paragraphs = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split("\n")
        .filter((l) => !HEADING_ONLY_LINE_RE.test(l))
        .join("\n")
        .trim(),
    )
    .filter((p) => p && !CLOSING_PARAGRAPH_RE.test(p));
  const opening = sentence.trim().replace(/^Kopsavilkums\s*:\s*/i, "");
  if (!opening) return paragraphs.join("\n\n");
  if (paragraphs.length > 0) {
    const [first, rest] = splitFirstSentence(paragraphs[0]!);
    if (isOpeningSentence(first, opening) || (OPENING_LIKE_RE.test(first) && !/\d/.test(first))) {
      if (rest) paragraphs[0] = rest;
      else paragraphs.shift();
    }
  }
  // 17.12 (5. kārta): secinājums tikai vienreiz - citur tekstā atkārtots (arī cita scenārija) secinājums ārā.
  const rest = paragraphs
    .map((p) => {
      const sents = sentencesSplit(p);
      const kept = sents.filter((x) => !isOpeningSentence(x, opening));
      return kept.length === sents.length ? p : kept.join(" ");
    })
    .filter(Boolean);
  return [opening, ...rest].join("\n\n");
}

/** @deprecated 17.12: secinājums ir sākumā - izmanto `applyReportOpeningSentence`. */
export const applyReportClosingSentence = applyReportOpeningSentence;

const OLD_DAMAGE_YEARS = 5;
/**
 * 17.12 (Golf reālais tests): summas kritērijs pēc avota diapazona AUGŠĒJĀS robežas. Golf 02.2013 notikumam
 * avoti dod 1 001-1 500 € un 1 300-1 400 €, bet aplēse ar rupju soli «1 000 - 2 000 €» - pie 1 500 € sliekšņa
 * viens rupjš diapazons pārvērta vecu bampera bojājumu par «jāpārbauda klātienē». 2 500 € = vienas ārējās detaļas
 * (bamperis / spārns / lukturis) atjaunošana; nesošo daļu remonts tiek atpazīts pēc apraksta (STRUCTURAL_DAMAGE_RE).
 */
export const COSMETIC_MAX_EUR = 2500;
const STRUCTURAL_DAMAGE_RE =
  /nesoš|rām[ij]|lonžeron|statn|drošības\s+spilven|airbag|apgāz|plūd|flood|ugun|fire|total|pilnīg|noraksti|struktur|šasij|frame|jumt|roof|krus|hail|zādz|theft|noņemts\s+no\s+reģistra|deregist|izņemt/iu;
const COSMETIC_DAMAGE_RE =
  /bamper|bumper|lukturi|lamp|light|spārn|fender|spogul|mirror|stikl|glass|skrāp|scratch|krāsojum|paint|iespiedum|dent|durv|door|pārseg|hood|bonnet|priekš|aizmugur|stūr|front|rear|corner|lokāl|kosmēt|virsbūv/iu;

function maxAmountEur(raw: string): number | null {
  const t = (raw ?? "").replace(/(\d)[\s\u00A0\u202F](?=\d{3}\b)/g, "$1");
  const nums = [...t.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
  const ok = nums.filter((n) => Number.isFinite(n) && n > 0);
  return ok.length ? Math.max(...ok) : null;
}

function dateMs(raw: string): number {
  const t = (raw ?? "").trim();
  let m = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[./]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  m = t.match(/\b((?:19|20)\d{2})\b/);
  return m ? Date.UTC(Number(m[1]), 0, 1) : 0;
}

export type DamageRowLike = { date: string; descriptionLv?: string; amount?: string; lossAmount?: string };

/**
 * Visi bojājumu ieraksti ≥ 5 g. veci un kosmētiski: apraksts bez nesošo daļu / pilnīga zaudējuma pazīmēm un
 * (diapazona augšējā robeža ≤ 2 500 € vai apraksts par bamperi / lukturi / spārnu u.tml.). Bez datuma vai bez pazīmēm - nē (drošāk).
 */
export function isOldCosmeticDamageOnly(rows: readonly DamageRowLike[], now: Date = new Date()): boolean {
  if (rows.length === 0) return false;
  const limit = now.getTime() - OLD_DAMAGE_YEARS * 365.25 * 24 * 3600 * 1000;
  return rows.every((r) => {
    const t = dateMs(r.date);
    if (t <= 0 || t > limit) return false;
    const desc = r.descriptionLv ?? "";
    if (STRUCTURAL_DAMAGE_RE.test(desc)) return false;
    const eur = maxAmountEur(r.amount || r.lossAmount || "");
    if (eur != null) return eur <= COSMETIC_MAX_EUR;
    return COSMETIC_DAMAGE_RE.test(desc);
  });
}

const REGISTRY_RESTRICTION_RE =
  /ierobežojum|aizliegum|noņemts no reģistra|izņemt\p{L}* no uzskaites|decommission|restriction|prohibition/iu;

/** Faktu lapas apakškopa, ko lieto noslēguma izvēlē. */
export type ReportClosingFactsLike = {
  /** `crossCountryCautious` - neliels kritums starp dažādu valstu reģistriem (faktu lapa). */
  rollbacks: ReadonlyArray<{
    crossCountryCautious?: boolean;
    fromKm?: number;
    toKm?: number;
    fromCountry?: string;
    toCountry?: string;
  }>;
  odometerAnomaly: boolean;
  carverticalMileageWarning: boolean;
  listingBelowRecorded?: ReadonlyArray<unknown>;
  registryStatusLines: readonly string[];
  totalLoss?: boolean;
  reportIncidentCount: number;
  damageEvidence: { total: number; hasDealerBodyOrGlassWork: boolean; rows?: readonly DamageRowLike[] };
  /** Negadījumu rindas ar summu (vecuma / summas pārbaudei). */
  incidents?: readonly DamageRowLike[];
  suspectedEntryErrors: ReadonlyArray<unknown>;
  alertBannerTexts: readonly string[];
  odometerLowReadings?: ReadonlyArray<{ kind: "isolated_low" | "real_drop"; date?: string; km?: number }>;
};

const TOTAL_LOSS_ROW_RE = /pilnīg\p{L}*\s+zaudējum|total\s*loss|totalschaden|wirtschaftlicher\s+totalschaden/iu;

/** Automātiskais brīdinājums, kas tikai atkārto bojājumu / negadījumu faktu (Golf: «reģistrēti … negadījumi»). */
const DAMAGE_ALERT_RE = /negadījum|zaudējum|bojājum|avārij|atlīdzīb/iu;

export function reportClosingSignalsFromFacts(facts: ReportClosingFactsLike, now: Date = new Date()): ReportClosingSignals {
  const cautious = facts.rollbacks.filter((r) => r.crossCountryCautious === true).length;
  const damageRows = [...(facts.damageEvidence.rows ?? []), ...(facts.incidents ?? [])];
  const oldCosmeticDamageOnly =
    facts.totalLoss !== true && damageRows.length > 0 && isOldCosmeticDamageOnly(damageRows, now);
  // 17.12: veciem kosmētiskiem bojājumiem arī to automātiskais brīdinājums nav atsevišķs «punkts» (citādi Golf -> clear_with_recommendations).
  const alerts = oldCosmeticDamageOnly
    ? facts.alertBannerTexts.filter((a) => !DAMAGE_ALERT_RE.test(a))
    : facts.alertBannerTexts;
  return {
    rollbackCount: facts.rollbacks.length - cautious,
    rollbackDetail: (() => {
      const r = facts.rollbacks.find((x) => x.crossCountryCautious !== true && x.fromKm != null && x.toKm != null);
      return r ? { fromKm: r.fromKm!, toKm: r.toKm!, fromCountry: r.fromCountry, toCountry: r.toCountry } : null;
    })(),
    cautiousDropCount: cautious,
    odometerAnomaly: facts.odometerAnomaly,
    carverticalMileageWarning: facts.carverticalMileageWarning,
    listingBelowRecordedCount: facts.listingBelowRecorded?.length ?? 0,
    registryRestrictionCount: facts.registryStatusLines.filter((l) => REGISTRY_RESTRICTION_RE.test(l)).length,
    // 17.12 (5. kārta): «pilnīgs zaudējums» bojājumu ierakstā (arī ja PDF detektors to nepaķēra) - būtisks bojājums.
    totalLoss: facts.totalLoss === true || damageRows.some((r) => TOTAL_LOSS_ROW_RE.test(r.descriptionLv ?? "")),
    reportIncidentCount: facts.reportIncidentCount,
    damageEvidenceCount: facts.damageEvidence.total,
    suspectedEntryErrorCount: facts.suspectedEntryErrors.length,
    isolatedLowReadingCount: (facts.odometerLowReadings ?? []).filter((l) => l.kind === "isolated_low").length,
    // Kritumi, kas jau ir «rollback» (serious), te neatkārtojas - tikai tad, ja rollback saraksts tukšs.
    odometerLowReadings:
      facts.rollbacks.length - cautious > 0
        ? []
        : (facts.odometerLowReadings ?? []).map((l) => ({ date: l.date ?? "", km: l.km })),
    alertCount: alerts.length,
    dealerBodyWork: facts.damageEvidence.hasDealerBodyOrGlassWork,
    oldCosmeticDamageOnly,
  };
}
