/**
 * Deterministiska pretrunu pārbaude pret KANONISKAJIEM FAKTIEM un starp laukiem.
 * Tekstu nemaina; tikai karodziņi adminam (E/W). Nav maksas modeļa.
 */
import type { RegistryCountryPeriod } from "@/lib/registry-country-periods";
import {
  CANONICAL_FACTS_HEADER,
  CROSS_COUNTRY_CAUTIOUS_DROP_MARKER,
  LARGE_ODOMETER_DROP_KM,
  SUSPECTED_ENTRY_ERROR_LINE_PREFIX,
  isMileageRelatedCommentField,
  rollbackMentionRequired,
  type CanonicalFacts,
} from "@/lib/canonical-facts-sheet";
import { formatForensicsInt } from "@/lib/admin-ai-mileage-forensics";
import {
  mileageRateAnomalySentenceLv,
  mileageRateAnomalyShortLv,
  sentenceCallsRateAnomalyCalm,
  textMentionsRateAnomaly,
} from "@/lib/mileage-rate-anomalies";
import { odometerCorrectionKms } from "@/lib/odometer-correction-estimate";
import { CSDD_RESTRICTIONS_NOT_CHECKED_LINE } from "@/lib/csdd-registry-signals";
import { SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import { extractCampaignCodes, splitSentences } from "@/lib/unit-facts/check";
import { compareFactCheckLevel, type FactCheckFlag, type FactCheckLevel } from "@/lib/unit-facts/types";
import {
  extractLoadedPowertrainIdentity,
  findPowertrainContradictions,
  powertrainContradictionsToFlags,
} from "@/lib/comment-powertrain-guard";
import {
  drivetrainContradictionsToFlags,
  extractVehicleDrivetrain,
  findDrivetrainContradictions,
} from "@/lib/registry-drivetrain";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import { findExportClaimsWithoutEvidence } from "@/lib/law-text-guards";
import { isFactCheckExemptSentence, isHypotheticalNegationSentence } from "@/lib/fact-check-context";
import {
  DEALER_RECORDS_MISSING_SHEET_LINE,
  dealerServiceRecordsMissing,
  findDealerDataMentions,
} from "@/lib/dealer-data-absent-guard";

export type ContradictionCheckInput = {
  text: string;
  field?: string;
  facts: CanonicalFacts;
  /** Citu lauku teksti (plain) — km/datumiem starp laukiem. */
  otherFieldTexts?: Array<{ field: string; label: string; text: string }>;
  /** Ielādētie avoti: OE VIN Lookup / dīleris / CSDD degviela un dzinējs. */
  sourceBlocks?: import("@/lib/admin-source-blocks").WorkspaceSourceBlocks;
  vin?: string | null;
  /** Avota komentāram: fokusa avota nosaukums (piem. „CSDD”, „AutoDNA”). */
  focusSourceLabel?: string | null;
  /** Fokusa avota datu teksts (km skaitļi `csdd_foreign_mileage` pārbaudei). */
  focusSourceText?: string | null;
};

const ROLLBACK_CONTEXT_RE = /kritum|korekcij|samazin|atgriez|atpakaļgait|rollback|griezt/i;

/** Visi km lieluma skaitļi tekstā („179 862”, „179862”, „179.862”). */
export function extractKmLikeNumbers(text: string): number[] {
  const out: number[] = [];
  for (const m of (text ?? "").matchAll(/(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d{4,7})(?![\d,]|\.\d)/g)) {
    const n = Number(m[1]!.replace(/[^\d]/g, ""));
    if (n >= 1_000) out.push(n);
  }
  return out;
}

function mentionsKm(text: string, km: number): boolean {
  return extractKmLikeNumbers(text).includes(km);
}

function isCsddFocus(field: string, focus?: string | null): boolean {
  if ((focus ?? "").trim().toLowerCase() === "csdd") return true;
  return field.toLowerCase().split(":")[0] === "csdd";
}

const ROLLBACK_MENTION_RE =
  /odometr|kritum|atpakaļgait|rollback|neatbilstīb.{0,40}nobrauk|nobraukum.{0,40}neatbilst|korekcij|anomāl/i;
/** Kategorisks manipulācijas apgalvojums („norāda uz manipulāciju”, „odometrs attīts”). */
const MANIPULATION_OVERCLAIM_RE =
  /(?:norād\p{L}*|liecin\p{L}*|apstiprin\p{L}*|pierād\p{L}*)\s+(?:uz\s+|par\s+)?(?:\p{L}+\s+){0,2}?(?:manipulācij|attīšan|attīt)|(?:konstatēt\p{L}*|fiksēt\p{L}*|skaidr\p{L}*|acīmredzam\p{L}*)\s+(?:odometra\s+)?manipulācij|odometrs\s+(?:ir\s+|tika\s+)?(?:attīts|griezts|tīts)|\bir\s+(?:odometra\s+)?manipulācij/iu;
/** Piesardzīgs formulējums - nav kategorisks. */
const MANIPULATION_HEDGE_RE = /iespējam\p{L}*|var\s+(?:būt|liecināt|norādīt)|nav\s+pierādīt/iu;
const MINIMISING_RE =
  /nelielas?\s+nobīd|niecīg\w*\s+(?:nobīd|atšķir|kritum)|minimāl\w*\s+(?:nobīd|atšķir)|sīkas?\s+atšķir|neliels\s+kritums/i;
const NO_ACCIDENT_RE =
  /\bnav\s+(fiksēt|reģistrēt|konstatēt|zinām)\w*.{0,40}(?:negadījum|csng|avārij)|(?:negadījum|avārij|csng)\w*.{0,30}\bnav\b/i;
/** „Nav bojājumu / atlīdzību / zaudējumu” - j26: plašāks par `NO_ACCIDENT_RE`. */
const NO_DAMAGE_RE =
  /\bnav\b.{0,50}(?:negadījum|csng|avārij|bojāj|atlīdz|zaudējum)|\bnav\s+(?:fiksēt|reģistrēt|konstatēt|zinām)\w*.{0,40}(?:negadījum|csng|avārij|bojāj|atlīdz|zaudējum)|(?:negadījum|avārij|csng|bojāj|atlīdz|zaudējum)\w*.{0,30}\bnav\b|bez\s+(?:negadījum|bojāj|avārij)\w*/i;
/** Lauki, kas apkopo visus avotus (ne viena avota komentārs). */
const CROSS_SOURCE_FIELDS = new Set(["summary", "technical_risks", "inspection", "incidents"]);
const LV_COUNT_WORDS: Record<string, number> = {
  viens: 1, divi: 2, trīs: 3, četri: 4, pieci: 5, seši: 6, septiņi: 7, astoņi: 8, deviņi: 9, desmit: 10,
};
const INCIDENT_TOTAL_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d{1,2}|${Object.keys(LV_COUNT_WORDS).join("|")})\\s+(?:bojājumu|negadījumu)(?:\\s*(?:/|un|vai)\\s*(?:bojājumu|negadījumu))?\\s+ierakst`,
  "giu",
);
function parseLvCountWord(raw: string): number | null {
  const t = raw.toLocaleLowerCase("lv");
  if (/^\d+$/.test(t)) return Number(t);
  return LV_COUNT_WORDS[t] ?? null;
}
/** Pilnīga zaudējuma / norakstīšanas statuss - nav bojājuma noliegums. */
const TOTAL_LOSS_STATUS_RE = /pilnīg\p{L}*\s+zaudējum\p{L}*|total\s+loss/giu;
/** Teikums par to, ka nav SUMMAS (ne bojājuma) - nav pretruna bojājumiem bez summas. */
const AMOUNT_ONLY_RE = /summ|\beur\b|€|apmēr|izmaks/i;
/** Neskaidrība („nav zināms, vai…”) - nav apgalvojums, ka bojājumu nav. */
const DAMAGE_UNCERTAIN_RE = /nav\s+(?:zināms|skaidrs|informācij\w*)\W{0,3}(?:\s+\S+){0,3}\s+vai\b/i;
/** Teikums pats apgalvo bojājumu (piem. „izsolē fiksēti bojājumi…, LTAB atlīdzības nav”). */
const DAMAGE_POSITIVE_RE =
  /bojājum\w*\s+(?:ir\s+)?(?:fiksēt|reģistrēt|konstatēt|norādīt)|(?<!nav\s)(?<!nav\s\S{1,12}\s)(?:fiksēt|reģistrēt|konstatēt|norādīt)\w*\s+(?:\S+\s+)?bojāj|bojājuma\s+dēļ/i;
/**
 * Sašaurināts «nav»: teikums neapgalvo, ka bojājumu kopumā nav, bet runā par
 * (a) vēlākiem / turpmākiem / papildu / citiem ierakstiem («Vēlāku bojājumu ierakstu nav.») vai
 * (b) ziņu trūkumu par bojājumu novēršanu («Ziņu par to, kur un kā bojājumi novērsti, datos nav.»).
 * Īstie noliegumi («Bojājumu ierakstu nav.», «bez bojājumiem») šeit neatbilst.
 */
const DAMAGE_REPAIR_VERB = "(?:novērst|salabot|remontēt|izlabot|likvidēt)\\w*";
const NARROWED_DAMAGE_ABSENCE_RE = new RegExp(
  [
    "(?<![\\p{L}])(?:vēlāk|turpmāk|jaunāk|papildu|cit(?:i|u|as|ās))\\p{L}*\\s+(?:bojājum|negadījum)\\p{L}*",
    `(?:ziņu|informācij\\p{L}*|datu)\\s+par\\s+to\\b[^.;]{0,50}\\bbojājum\\p{L}*\\s+(?:ir\\s+)?${DAMAGE_REPAIR_VERB}`,
    `bojājum\\p{L}*\\s+(?:ir\\s+)?${DAMAGE_REPAIR_VERB}[^.;]{0,20}\\b(?:datos|avotos)\\s+nav\\b`,
  ].join("|"),
  "iu",
);
/** j26: dīlera skaitu etiķete -> teksta atpazīšana (LV). */
const DEALER_COUNT_TEXT_RE: Array<{ label: RegExp; re: string }> = [
  {
    label: /^dzinēja eļļas maiņas$/i,
    // 24.11 audits: «kārbas eļļa» / «sadales kārbas eļļa» nav dzinēja eļļa.
    re: "(?:dzinēja|motor)\\p{L}*\\s+eļļ\\p{L}*|(?<!(?:kārb|dsg|pārnesum|sadales|diferenciāļ|reduktor|stūres|haldex)\\p{L}*\\s+)eļļas\\s+maiņ\\p{L}*",
  },
  { label: /^kārbas eļļas maiņas$/i, re: "(?:kārb|dsg|pārnesumkārb)\\p{L}*\\s+(?:eļļ|apkop|šķidr)\\p{L}*" },
];

function dealerCountMentionSource(label: string): string {
  const known = DEALER_COUNT_TEXT_RE.find((d) => d.label.test(label.trim()));
  if (known) return known.re;
  return label
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => `${w.slice(0, Math.max(4, w.length - 2)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\p{L}*`)
    .join("\\s+");
}

/** Ieraksta / vizītes vārdi - teikums runā par konkrētu ierakstu. */
const SINGLE_RECORD_WORD_RE = /(?<!\p{L})(?:ierakst\p{L}*|vizīt\p{L}*|apmeklējum\p{L}*)(?!\p{L})/iu;
/** Kopējs noliegums («nevienas», «visos ierakstos», «nekad») - attiecas uz visu, ne vienu ierakstu. */
const GLOBAL_NEGATION_RE = /(?<!\p{L})(?:nevien\p{L}*|visos|visu\s+ierakst|nekad|kopumā)(?!\p{L})/iu;
const FULL_DATE_RE = /\b(\d{1,2})\.(\d{1,2})\.((?:19|20)\d{2})\b/g;

function normDate(d: string): string {
  const m = d.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[1]!.padStart(2, "0")}.${m[2]!.padStart(2, "0")}.${m[3]}`;
  const iso = d.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : d.trim();
}

/**
 * 04.12: teikums nosauc konkrētu ierakstu ar pilnu datumu, kura NAV komponenta datumos, un nav kopēja
 * nolieguma vārda - tas apraksta šo ierakstu («remonta ieraksts bez norādes par eļļas maiņu»), ne visus.
 */
export function isSingleRecordScopedSentence(sentence: string, componentDates: readonly string[]): boolean {
  if (!SINGLE_RECORD_WORD_RE.test(sentence) || GLOBAL_NEGATION_RE.test(sentence)) return false;
  const dates = [...sentence.matchAll(FULL_DATE_RE)].map((m) => normDate(m[0]));
  if (dates.length === 0) return false;
  const known = new Set(componentDates.map(normDate));
  return dates.every((d) => !known.has(d));
}

/** „nav (nevienas) X” / „X nav” / „bez X” tuvu komponentam. */
/** Teikums apraksta intervālu/periodu bez darba, nevis to, ka darba nav vispār. */
const DEALER_GAP_SENTENCE_RE =
  /\b(?:pagāju(?:ši|sis|šas)|pagājis)\s+(?:\d+|vairāk nekā \d+)\s+(?:mēneš|gad|dien)|\bno\s+(?:šī|tā|šā)\s+ieraksta\b|\bkopš\s+pēdēj|\bpēc\s+pēdēj(?:ās|ā)\s+(?:maiņas|ieraksta)|\bperiodā\s+(?:pēc|no|starp)\b|\bstarp\s+(?:šīm|tām|abām)\s+maiņām|\b(?:starp|no)\s+\d[\d\s\u00a0\u202f.]*(?:km)?\s+(?:un|līdz)\s+\d[\d\s\u00a0\u202f.]*km\b/i;

function negatesDealerComponent(sentence: string, mention: string): boolean {
  const before = new RegExp(`(?:\\bnav\\b|nevien\\p{L}*|netika|\\bbez\\b)(?:\\s+\\S+){0,4}?\\s+(?:${mention})`, "iu");
  const after = new RegExp(`(?:${mention})(?:\\s+\\S+){0,3}?\\s+(?:nav|netika)\\b`, "iu");
  return before.test(sentence) || after.test(sentence);
}

const COUNTRY_STAY_RE = /posm|ekspluatācij|ekspluatēt|lietot|atradās|reģistrēt|izmantot/i;
const COUNTRY_STEMS: Array<[string, string]> = [
  ["zviedrij", "Zviedrija"],
  ["somij", "Somija"],
  ["dānij", "Dānija"],
  ["igaunij", "Igaunija"],
  ["nīderland", "Nīderlande"],
];

const NO_RECALL_RE =
  /\bnav\s+(fiksēt|reģistrēt|konstatēt|atrast|zinām)\w*.{0,40}(?:atsaukum|kampaņ)|(?:atsaukum|kampaņ)\w*.{0,30}\bnav\b/i;
const OWNER_COUNT_RE = /(\d{1,2})\s+īpašniek(?!(?:u|a)\s+maiņ)/gi;
const OWNER_CHANGE_RE = /(\d{1,2})\s+īpašnieku\s+maiņ/gi;
/**
 * 21.11 (Nils): „Pirmā reģistrācija Latvijā” ir pareizs nosaukums arī importētam auto - tā nav pretruna.
 * Pretruna ir apgalvojums, ka auto pirmā reģistrācija (izcelsme) vispār ir Latvijā.
 */
const FIRST_REG_LV_RE =
  /pirmā\s+reģistrācija\s*(?:[:\-–]|\bir\b|\bbija\b)\s*[^.\n]{0,30}latvij|izcelsmes\s+valst.{0,20}latvij|pirmo\s+reizi\s+reģistrēt\w*\s+latvijā|(?:jauns|no\s+jauna)\s+(?:iegādāt\w*\s+)?latvijā/i;
const FIRST_REG_DE_RE = /pirmā\s+reģistrācija.{0,40}vācij|izcelsmes\s+valst.{0,20}vācij/i;
const ATSAVINASANAI_RE = /atsavināšanai/i;
/** „nav atzīmēti atsavināšanas aizliegumi”, „bez liegumiem”, „apgrūtinājumu nav”. */
const NO_RESTRICTIONS_CLAIM_RE =
  /(?:\bnav\b|\bbez\b|\bnekād\p{L}*)[^.!?\n]{0,80}(?:\bliegum|aizliegum|apgrūtinājum)|(?:\bliegum|aizliegum|apgrūtinājum)\p{L}*[^.!?\n]{0,60}\bnav\b/iu;
const LEAK_PHRASES: Array<{ re: RegExp; id: string; label: string }> = [
  { re: /operatora\s+norād/i, id: "leak_operator_notes", label: "operatora norādes" },
  { re: /šajā\s+auditā/i, id: "leak_this_audit", label: "šajā auditā" },
  {
    re: /kā\s+minēts.{0,40}(?:sadaļ|komentār)|skat(?:īt|\.)\s+(?:1\.|2\.|3\.)|nobraukuma\s+vēstures\s+komentār|tehnisko\s+risku\s+analīzē\s+jau/i,
    id: "leak_other_section",
    label: "atsauce uz citu sadaļu",
  },
];

const LV_MONTHS: Record<string, string> = {
  janvār: "01",
  februār: "02",
  mart: "03",
  aprīl: "04",
  maij: "05",
  jūnij: "06",
  jūlij: "07",
  august: "08",
  septembr: "09",
  oktobr: "10",
  novembr: "11",
  decembr: "12",
};

function normalizeDateToken(raw: string): string {
  const t = raw.trim();
  const dmy = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (dmy) {
    const y = dmy[3]!.length === 2 ? `20${dmy[3]}` : dmy[3]!;
    return `${y}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  }
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return t;
  return t;
}

function haystackHasDate(haystack: string, token: string): boolean {
  const n = normalizeDateToken(token);
  const compact = haystack.replace(/[.\-/]/g, "");
  const nCompact = n.replace(/-/g, "");
  if (haystack.includes(token) || haystack.includes(n) || compact.includes(nCompact)) return true;
  const parts = n.split("-");
  if (parts.length === 3) {
    const [y, m, d] = parts;
    if (haystack.includes(`${d}.${m}.${y}`) || haystack.includes(`${y}.${m}`)) return true;
  }
  return false;
}

function haystackHasMonthYear(haystack: string, year: string, month: string, monthLv: string): boolean {
  const compact = haystack.replace(/[.\-/]/g, " ");
  if (compact.includes(`${year} ${month}`) || haystack.includes(`${month}.${year}`) || haystack.includes(`${year}-${month}`)) {
    return true;
  }
  return new RegExp(`${year}.{0,12}${monthLv}`, "i").test(haystack);
}

const KM_READING_RE = /\b(\d{1,3})(?:[\s\u00a0](\d{3})|\.(\d{3}))?\s*km\b/gi;
const KM_EXCLUDE_WINDOW_RE = /intervāl|interval|starpīb/i;
const KM_EXCLUDE_IMMEDIATE_RE =
  /(?:\bpēc|\blīdz|\bik|\bno\s+[\d\s.]{1,12}\s+līdz|\bvairāk\s+nekā|\bvairāk\s+kā|\bmazāk\s+nekā|\bmazāk\s+kā)\s*$/i;
const KM_INCLUDE_RE = /\bpie\b|\bnobraukum|\bodometr|\brādījum/i;
const KM_DATE_NEAR_RE = /\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|\b20\d{2}\.\s*gada/i;

function parseKmMatch(m: RegExpExecArray): number | null {
  const head = Number(m[1]);
  const tail = m[2] ?? m[3];
  const n = tail ? head * 1000 + Number(tail) : head;
  return n >= 1000 ? n : null;
}

/**
 * 01.12 (A10): aprēķināts noskrējiens - posma nobraukums, starpība, kritums, „par X km mazāk”, Δ -
 * nav fiksēts odometra rādījums, tāpēc to nesalīdzina ar avotu rādījumiem.
 * Pazīme tieši pirms skaitļa (līdz 2 vārdiem, piem. „nobraukti aptuveni 15 730 km”).
 */
const KM_COMPUTED_BEFORE_RE =
  /(?:\bnobrauk(?:ti|ts|ta|tas|tie|a)\b|\bnobrauca\b|\bnobraucis\b|\bnoskrē\p{L}*|\bpieau\p{L}*|\bpalielin\p{L}*|\bsamazin\p{L}*|\bkritu\p{L}*|\bkrit\p{L}*\s+par|\bstarpīb\p{L}*|\batšķirīb\p{L}*|\bposms\b|\bposma\s+nobraukum\p{L}*|Δ|\bdelta\b)\s*[:\-–]?\s*(?:(?:par|aptuveni|apmēram|apm\.|ap\.|tikai|vēl|vismaz|kopā|vien|gandrīz|~|≈|\+|−)\s*){0,3}$/iu;
/** Pazīme tieši aiz „X km” (piem. „par 4 135 km mazāk”, „15 730 km starpība”). */
const KM_COMPUTED_AFTER_RE = /^\s*(?:mazāk|vairāk|lielāk|zemāk|augstāk|starpīb|atšķirīb|kritum|pieaugum|garāk|īsāk)/iu;

/**
 * 04.12 (A10, vispārināts): zīme vai „par” tieši pirms skaitļa («+15 730 km», «atšķiras par 15 730 km»,
 * «palielinājies par aptuveni 15 730 km») - starpība, ne rādījums.
 */
const KM_COMPUTED_SIGN_RE = /(?:(?:^|[\s(])[+±]|\bpar)\s*(?:aptuveni|apmēram|apm\.|~|≈)?\s*$/iu;
/**
 * 04.12 (A10): posma / perioda vārds teikuma daļā pirms skaitļa («Šajā posmā - 15 730 km», «periodā starp abām
 * apskatēm ~15 730 km», «četros gados 15 730 km»), ja starp to un skaitli nav rādījuma pazīmes («rādījums», «pie»).
 */
const KM_COMPUTED_SCOPE_RE =
  /(?:\bposm\p{L}*|\bperiod\p{L}*|\blaikā\b|\bgados\b|\bmēnešos\b|\bstarp\b[^.;]{0,50}\bun\b)(?![^.;]*?(?:rādījum|odometr|\bpie\b|\bnobraukums\b))[^.;]*$/iu;

const KM_COMPUTED_SPAN_RE = /\b(?:pēdēj|nākam)\p{L}*\s+(?:(?:aptuveni|apmēram|~|≈)\s*)?$/iu;
const KM_RANGE_OR_THRESHOLD_BEFORE_RE = /(?:\bno|\blīdz|\bpēc|\bvirs|\bpie|\bap)\s*(?:[\d\s.]*\d\s*)?$/iu;

/** Vai „X km” šajā vietā ir aprēķināts noskrējiens (starpība / posms), nevis odometra rādījums. */
export function isComputedDistanceKmContext(text: string, matchIndex: number, matchLength: number): boolean {
  const before = text.slice(Math.max(0, matchIndex - 60), matchIndex).replace(/\s+/g, " ");
  if (KM_COMPUTED_BEFORE_RE.test(before)) return true;
  if (KM_COMPUTED_SIGN_RE.test(before)) return true;
  // «pēdējos (aptuveni) 27 000 km», «nākamo 60 000 km» - nobraukts / nobraucams posms, ne rādījums.
  if (KM_COMPUTED_SPAN_RE.test(before)) return true;
  // Tikai tās pašas teikuma daļas (pēc pēdējā komata / kola) posma vārds; diapazons / robeža («no … līdz»,
  // «pēc», «virs», «pie») paliek rādījuma / sliekšņa forma.
  const clause = before.split(/[,:]/).pop() ?? before;
  if (!KM_RANGE_OR_THRESHOLD_BEFORE_RE.test(before) && KM_COMPUTED_SCOPE_RE.test(clause)) return true;
  const after = text.slice(matchIndex + matchLength, matchIndex + matchLength + 40);
  return KM_COMPUTED_AFTER_RE.test(after);
}

/**
 * 04.12 (A10, kā #1507 eļļai): skaitlis, kas ir starpība starp diviem rādījumiem, NAV pretruna ar rādījumiem.
 * Pāri: (1) km tajā pašā teikumā (jebkurā kontekstā), (2) datētie rādījumi, kuru datumi minēti teikumā,
 * (3) hronoloģiski blakus esošie rādījumi (posma nobraukums) un jaunākais pret katru. Pielaide ±max(150 km, 1 %).
 */
export function isDerivedKmDifference(
  km: number,
  sentence: string,
  readings: readonly { date: string; km: number }[],
  latestKm: number | null,
): boolean {
  const close = (d: number) => Math.abs(d - km) <= Math.max(150, km * 0.01);
  const pairsHit = (vals: readonly number[]) => {
    for (let i = 0; i < vals.length; i += 1) {
      for (let j = i + 1; j < vals.length; j += 1) if (close(Math.abs(vals[j]! - vals[i]!))) return true;
    }
    return false;
  };
  const inSentence: number[] = [];
  const re = new RegExp(KM_READING_RE.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    const n = parseKmMatch(m);
    if (n != null && n !== km) inSentence.push(n);
  }
  if (pairsHit(inSentence)) return true;
  const dated = readings.filter((r) => r.date && sentenceHasRowDate(sentence, [r.date])).map((r) => r.km);
  if (pairsHit([...dated, ...inSentence])) return true;
  const chrono = [...readings]
    .map((r) => ({ ...r, t: Date.parse(normalizeDateToken(r.date)) }))
    .filter((r) => Number.isFinite(r.t))
    .sort((a, b) => a.t - b.t);
  for (let i = 1; i < chrono.length; i += 1) if (close(Math.abs(chrono[i]!.km - chrono[i - 1]!.km))) return true;
  if (latestKm != null && chrono.some((r) => close(Math.abs(latestKm - r.km)))) return true;
  return false;
}

/** Aprēķinātie noskrējieni tekstā (posms, starpība, kritums) - tie NAV odometra rādījumi. */
export function extractComputedDistanceKms(text: string): number[] {
  const out: number[] = [];
  const re = new RegExp(KM_READING_RE.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!isComputedDistanceKmContext(text, m.index, m[0].length)) continue;
    const n = parseKmMatch(m);
    if (n != null) out.push(n);
  }
  return out;
}

/** Vai „X km” ir odometra rādījums, ne intervāls / diapazons / „pēc/līdz/ik” / aprēķināta starpība. */
export function isOdometerReadingKmContext(text: string, matchIndex: number, matchLength = 0): boolean {
  const before = text.slice(Math.max(0, matchIndex - 80), matchIndex);
  const window = text.slice(Math.max(0, matchIndex - 80), matchIndex + 28);
  if (KM_EXCLUDE_WINDOW_RE.test(window)) return false;
  if (isComputedDistanceKmContext(text, matchIndex, matchLength)) return false;
  if (KM_EXCLUDE_IMMEDIATE_RE.test(before.replace(/\s+/g, " "))) return false;
  if (KM_INCLUDE_RE.test(before)) return true;
  if (KM_DATE_NEAR_RE.test(before)) return true;
  return false;
}

/** Tikai odometra rādījumi (pie X km, nobraukums X km, datēts rādījums). */
export function extractOdometerReadingKms(text: string): number[] {
  const out: number[] = [];
  const re = new RegExp(KM_READING_RE.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!isOdometerReadingKmContext(text, m.index, m[0].length)) continue;
    const n = parseKmMatch(m);
    if (n != null) out.push(n);
  }
  return out;
}

function kmNumbers(text: string): number[] {
  return extractOdometerReadingKms(text);
}

function flagKey(f: FactCheckFlag): string {
  return `${f.id}|${f.sentence}`;
}

/** Teikums runā tikai par Latvijas reģistriem (CSDD / CSNg / LTAB / „vietēji”), ne par visiem avotiem. */
const LOCAL_REGISTRY_SCOPE_RE = /\bcsdd\b|\bcsng\b|\bltab\b|vietēj|latvijas\s+(?:reģistr|apdrošin|policij)/i;
const ALL_SOURCES_SCOPE_RE = /vis(?:os|i|ām)\s+(?:avot|reģistr|datu)|nevienā\s+avot|ārvalst|ārzem|starptautisk|neatkarīg/i;

function isLocalRegistryScopedSentence(sentence: string): boolean {
  return LOCAL_REGISTRY_SCOPE_RE.test(sentence) && !ALL_SOURCES_SCOPE_RE.test(sentence);
}

function isLocalIncidentSource(sourceLabel: string, country: string): boolean {
  return /\b(?:ltab|csdd|csng)\b/i.test(sourceLabel) || /^(?:lv|latvija)$/i.test(country.trim());
}

/** „N īpašnieki ārvalstīs / pirms ievešanas”, kur N = kopā - LV. */
function isForeignOwnerShareMention(
  sentences: string[],
  n: number,
  total: number,
  latviaOwners: number | null | undefined,
): boolean {
  if (latviaOwners == null || total - latviaOwners !== n) return false;
  const re = new RegExp(`\\b${n}\\s+īpašniek`, "i");
  return sentences.some((s) => re.test(s) && /ārvalst|ārzem|pirms\s+(?:ievešan|import)|ārpus\s+latvij/i.test(s));
}

/** 26.12: «Dānijā 2 īpašnieki», ja lapā «Latvijā: 1 | Dānijā: 2» - valsts skaits, ne kopskaits. */
function isCountryOwnerShareMention(sentences: string[], n: number, noteLine: string): boolean {
  const places = [...noteLine.matchAll(/(\p{L}+):\s*(\d+)/gu)].filter((m) => Number(m[2]) === n).map((m) => m[1]!.toLowerCase());
  if (places.length === 0) return false;
  const re = new RegExp(`(?<!\\d)${n}\\s+īpašniek`, "i");
  const hits = sentences.filter((s) => re.test(s));
  return hits.length > 0 && hits.every((s) => places.some((p) => s.toLowerCase().includes(p)));
}

function firstMatchingSentence(sentences: string[], re: RegExp): string {
  return sentences.find((s) => re.test(s)) ?? sentences[0] ?? "";
}

/* ---------- 24.11 audits: negāciju tvērums ---------- */

/** Avota nosaukumi teikumā → avota etiķetes atpazīšana rindās (sourceLabel). */
const NAMED_SOURCE_SCOPES: Array<{ re: RegExp; label: RegExp }> = [
  { re: /\bautodna\b/i, label: /autodna/i },
  { re: /\bcarvertical\b|\bcar\s*vertical\b/i, label: /carvertical|car\s*vertical/i },
  { re: /\bltab\b|\bocta\b/i, label: /ltab|octa/i },
  { re: /\bcsdd\b/i, label: /csdd/i },
  // CSNg (ceļu satiksmes negadījumi) Latvijā = CSDD / LTAB / OCTA ieraksti.
  { re: /\bcsng\b/i, label: /csdd|csng|ltab|octa/i },
  { re: /dīler/i, label: /dīler|dealer|oneauto|serviss/i },
  { re: /izsol/i, label: /izsol|auction|copart|iaai|autobid|openlane|bca|thecarapi/i },
  { re: /\bcarfax\b/i, label: /carfax/i },
  { re: /car\.info/i, label: /car\.info/i },
];
const THIS_SOURCE_RE = /šajā\s+avotā|šis\s+avots|šī\s+avota|avotā\s+nav|šajā\s+(?:pārskatā|izziņā|atskaitē)/i;

/** Rindas avots, ko teikums nosauc (vai fokusa avots), - null, ja teikums avotu nenosauc. */
function sentenceSourceScope(sentence: string, focusSourceLabel?: string | null): RegExp[] | null {
  // «visos avotos», «nevienā avotā» - teikums attiecas uz visiem avotiem.
  if (ALL_SOURCES_SCOPE_RE.test(sentence)) return null;
  // Avoti, kas nosaukti līdz negācijai («CSDD un AutoDNA reģistros nav ..., CarVertical uzrāda ...»).
  const neg = sentence.search(/\bnav\b|\bnetika\b|\bbez\b/i);
  const head = neg >= 0 ? sentence.slice(0, neg + 40) : sentence;
  const headHits = NAMED_SOURCE_SCOPES.filter((x) => x.re.test(head)).map((x) => x.label);
  if (headHits.length > 0) return headHits;
  const hits = NAMED_SOURCE_SCOPES.filter((x) => x.re.test(sentence)).map((x) => x.label);
  if (hits.length > 0) return hits;
  const focus = (focusSourceLabel ?? "").trim();
  if (focus && THIS_SOURCE_RE.test(sentence)) {
    return [new RegExp(focus.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").split(/\s+/)[0]!, "i")];
  }
  return null;
}

/** Avota komentāra lauks bez nosaukta avota: tvērums ir pats avots (izņemot «visos avotos»). */
function ownSourceScope(sentence: string, field: string | undefined, focusSourceLabel?: string | null): RegExp[] | null {
  if (ALL_SOURCES_SCOPE_RE.test(sentence) || (field && CROSS_SOURCE_FIELDS.has(field))) return null;
  const label = ((SOURCE_BLOCK_LABELS as Record<string, string>)[field ?? ""] ?? focusSourceLabel ?? "").trim();
  const known = NAMED_SOURCE_SCOPES.find((x) => x.re.test(label));
  return known ? [known.label] : null;
}

/** Negācija attiecas uz īpašību, ne uz bojājuma esamību («nav kosmētisks», «summa nav zināma»). */
const PROPERTY_NEGATION_RE =
  /\bnav\s+(?:tikai\s+|vien\s+)?(?:kosmētisk|kritisk|būtisk|nopietn|strukturāl|smag|liel|maz|pieejam|precizēt|detalizēt|aprakstīt|zinām\p{L}*\s+(?:summ|apmēr|apjom|cēlon|detaļ)|skaidr|norādīt\p{L}*\s+(?:summ|apmēr|apjom|cēlon|apraksts))|(?:summ|apmēr|apjom|apraksts|cēlon|detaļ)\p{L}*\s+(?:\S+\s+)?nav\b/iu;
/** Nosacījums («ja ... nav», «ja apstiprinās, ka ... nav») - nav apgalvojums. */
const CONDITIONAL_RE = /(?:^|[,;:(]\s*|\s)(?:ja|ja\s+tiek|ja\s+apstiprin\p{L}*|gadījumā,?\s+ja)\s/iu;

/** «nav bijis kritisks», «konstruktīvu bojājumu pazīmju nav», «nav zināms ...» - īpašība / neziņa. */
const PROPERTY_NEGATION_EXTRA_RE =
  /\bnav\s+(?:bijis|bijusi|bija|ir)\s+(?:kritisk|būtisk|nopietn|smag|liel|strukturāl)|(?:konstruktīv|strukturāl|kritisk|būtisk|nopietn|smag)\p{L}*\s+(?:\S+\s+){0,2}bojājum|\bnav\s+zinām/iu;
/** Pārbaudes norādes («pārliecināties, vai nav noplūdes») - nav apgalvojums par datiem. */
const INSTRUCTION_RE = /\b(?:vai|lai)\s+(?:\S+\s+){0,3}nav\b|jāpārbauda|pārliecin|ieteicam|pārbaudīt\b|novērtē/iu;

function isNegationExempt(sentence: string): boolean {
  return (
    // 27.11 (Nils): hipotētiski / neziņas teikumi un obligātās eļļas piebildes nav apgalvojums.
    isFactCheckExemptSentence(sentence) ||
    PROPERTY_NEGATION_RE.test(sentence) ||
    PROPERTY_NEGATION_EXTRA_RE.test(sentence) ||
    CONDITIONAL_RE.test(sentence) ||
    INSTRUCTION_RE.test(sentence)
  );
}

/** Virsraksts (rinda bez darbības vārda, < 8 vārdi) - nav apgalvojums. */
export function looksLikeHeading(sentence: string): boolean {
  const t = sentence.trim();
  if (/[.!?]$/.test(t)) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length >= 8) return false;
  return !/\b(?:ir|bija|nav|tika|tiek|bijis|bijusi|reģistrēt\p{L}*|iegādāt\p{L}*|ievest\p{L}*|pārdot\p{L}*)\b/iu.test(t);
}

/** «pēc 2019. gada», «kopš 2020», «līdz 2018» → filtrs gadiem. */
function sentenceYearFilter(sentence: string): ((year: number) => boolean) | null {
  // 27.11: periods «no 2012. gada jūnija līdz 2013. gada augustam», «starp 2019 un 2022», «2014-2016».
  const range =
    sentence.match(
      /(?<!\p{L})(?:[Nn]o|[Ss]tarp)\s+(?:\d{1,2}\.\d{1,2}\.)?((?:19|20)\d{2})(?:[^.!?]|\.(?!\s+\p{Lu})){0,40}?(?<!\p{L})(?:līdz|un)\s+(?:\d{1,2}\.\d{1,2}\.)?((?:19|20)\d{2})/u,
    ) ?? sentence.match(/\b((?:19|20)\d{2})\s*-\s*((?:19|20)\d{2})\b/);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (b >= a) return (y) => y >= a && y <= b;
  }
  const after = sentence.match(/\bpēc\s+(?:\d{1,2}\.\d{1,2}\.)?((?:19|20)\d{2})/i);
  if (after) return (y) => y > Number(after[1]);
  const since = sentence.match(/\b(?:kopš|no)\s+(?:\d{1,2}\.\d{1,2}\.)?((?:19|20)\d{2})/i);
  if (since) return (y) => y >= Number(since[1]);
  const until = sentence.match(/\b(?:līdz|pirms)\s+(?:\d{1,2}\.\d{1,2}\.)?((?:19|20)\d{2})/i);
  if (until) return (y) => y <= Number(until[1]);
  return null;
}

function yearOfLoose(date: string): number | null {
  const m = (date ?? "").match(/\b((?:19|20)\d{2})\b/);
  return m ? Number(m[1]) : null;
}

/* ---------- 24.11 audits: km tekstā ---------- */

/** «km gadā», «km/gadā», «vidēji», intervāli, diapazoni - nav odometra rādījums. */
const KM_RATE_OR_RANGE_RE =
  /km\s*(?:\/\s*(?:gad|g\.|mēn|year)|gadā|mēnesī|per\s+year|a\s+year)|gada\s+laikā|vidēj\p{L}*|ik\s+pēc|intervāl|\d\s*(?:–|-|līdz)\s*\d{1,3}(?:[\s\u00a0]\d{3})*\s*km|starp\s+\d|robež|diapazon/iu;
const KM_CURRENT_CLAIM_RE = /pašreiz|šobrīd|aktuāl|jaunāk|pēdēj\p{L}*\s+(?:fiksēt|rādījum)|odometrā\s+(?:ir|rāda)/iu;

function kmClose(a: number, km: number): boolean {
  return Math.abs(a - km) <= Math.max(1500, a * 0.02);
}

function sentenceHasRowDate(sentence: string, rowDates: readonly string[]): boolean {
  for (const d of rowDates) {
    const t = d.trim();
    if (!t) continue;
    const n = normalizeDateToken(t);
    const [y, m, dd] = n.split("-");
    if (sentence.includes(t)) return true;
    if (y && m && dd && (sentence.includes(`${dd}.${m}.${y}`) || sentence.includes(`${m}.${y}`))) return true;
  }
  return false;
}

/** Dīlera ierakstu nav: faktu lapas rinda (arī no prompta) vai, ja lapa neko nesaka, avotu bloki. */
function dealerRecordsMissingFor(input: ContradictionCheckInput): boolean {
  const sheet = input.facts.sheet ?? "";
  if (sheet.includes("Dīlera fakti (latviski)")) return false;
  if (sheet.includes(DEALER_RECORDS_MISSING_SHEET_LINE)) return true;
  return input.sourceBlocks ? dealerServiceRecordsMissing(input.sourceBlocks) : false;
}

export function checkCommentContradictions(input: ContradictionCheckInput): FactCheckFlag[] {
  const text = (input.text ?? "").trim();
  if (!text) return [];
  const facts = input.facts;
  const field = input.field ?? "";
  const sentences = splitSentences(text);
  const flags: FactCheckFlag[] = [];
  const seen = new Set<string>();
  const push = (partial: Omit<FactCheckFlag, "level"> & { level?: FactCheckLevel }) => {
    const f: FactCheckFlag = { ...partial, level: partial.level ?? "E" };
    const k = flagKey(f);
    if (seen.has(k)) return;
    seen.add(k);
    flags.push(f);
  };

  if (input.sourceBlocks) {
    const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
    for (const flag of powertrainContradictionsToFlags(findPowertrainContradictions(text, identity))) {
      push(flag);
    }
  }

  // 0a) 02.12 (Nils): dīlera ierakstu nav, bet teksts runā par «dīlera datiem» («… nav fiksēts»). Mēs to nezinām.
  if (dealerRecordsMissingFor(input)) {
    for (const hit of findDealerDataMentions(text)) {
      push({
        id: "dealer_data_absent",
        kind: "dealer_data_absent",
        level: "E",
        message: "Šim pasūtījumam dīlera datu nav - teksts nedrīkst apgalvot, kas dīlera datos ir vai nav.",
        sentence: hit.sentence,
      });
    }
  }

  // 0b) 21.11: piedziņa - oficiālais reģistrs (DMR 1 dzenošā ass) pret „4Motion / AWD” tekstā.
  const drivetrain = facts.drivetrain ?? (input.sourceBlocks ? extractVehicleDrivetrain(input.sourceBlocks) : null);
  for (const flag of drivetrainContradictionsToFlags(findDrivetrainContradictions(text, drivetrain))) push(flag);

  // 1) Odometra kritums / CarVertical brīdinājums jāpiemin (tikai laukos, kur tas ir vietā).
  if (rollbackMentionRequired(field, facts, input.focusSourceLabel)) {
    if (!ROLLBACK_MENTION_RE.test(text)) {
      const drop = facts.maxRollbackDropKm;
      push({
        id: "rollback_omitted",
        kind: "rollback_omitted",
        level: "E",
        message: `Nobraukuma datos ir odometra kritums${drop ? ` (${formatForensicsInt(drop)} km)` : ""}${facts.carverticalMileageWarning ? " un/vai CarVertical brīdinājums" : ""}, bet šis komentārs to nepiemin.`,
        sentence: firstMatchingSentence(sentences, /nobrauk|odometr|km/i) || sentences[0]!,
      });
    }
  }
  // 1b) 18.12 (Nils, BMW 530d): tempa anomālija (aprēķināta kodā) jāpiemin nobraukumā un kopsavilkumā; «mierīgs /
  // normāls lietošanas posms» par to ir kļūda. Pirms PDF rāda «Nav pieminēts: mazs nobraukums 06.2020-06.2022».
  if (field === "mileage" || field === "summary") {
    for (const a of facts.mileageRateAnomalies ?? []) {
      const calm = sentences.find((s) => sentenceCallsRateAnomalyCalm(s, a));
      if (calm) {
        push({
          id: `rate_anomaly_calm_${a.fromLabel}_${a.toLabel}`,
          kind: "rate_anomaly_omitted",
          level: "E",
          message: `Nosaukts par mierīgu / normālu: ${mileageRateAnomalyShortLv(a)}. Šim auto tas ir neparasti. Ieteicamais teikums: «${mileageRateAnomalySentenceLv(a)}»`,
          sentence: calm,
        });
      } else if (!textMentionsRateAnomaly(text, a)) {
        push({
          id: `rate_anomaly_omitted_${a.fromLabel}_${a.toLabel}`,
          kind: "rate_anomaly_omitted",
          level: "E",
          message: `Nav pieminēts: ${mileageRateAnomalyShortLv(a)}. Ieteicamais teikums: «${mileageRateAnomalySentenceLv(a)}»`,
          sentence: firstMatchingSentence(sentences, /nobrauk|km\s+gadā|temp/i) || sentences[0]!,
        });
      }
    }
  }
  if (
    isMileageRelatedCommentField(field) &&
    facts.maxRollbackDropKm >= LARGE_ODOMETER_DROP_KM &&
    MINIMISING_RE.test(text)
  ) {
    push({
      id: "rollback_minimised",
      kind: "rollback_minimised",
      level: "E",
      message: `Kritums ${formatForensicsInt(facts.maxRollbackDropKm)} km nav „nelielas nobīdes”.`,
      sentence: firstMatchingSentence(sentences, MINIMISING_RE),
    });
  }

  // 1a) 01.12 (Nils, #20): neliels kritums starp dažādu valstu reģistriem - kategorisks „norāda uz manipulāciju”
  // ir par stipru; jāraksta „iespējama odometra korekcija vai datu neatbilstība; jāpārbauda”.
  if (facts.rollbacks.length > 0 && facts.rollbacks.every((r) => r.crossCountryCautious)) {
    for (const sentence of sentences) {
      if (!MANIPULATION_OVERCLAIM_RE.test(sentence) || MANIPULATION_HEDGE_RE.test(sentence)) continue;
      push({
        id: "manipulation_overclaim",
        kind: "contradiction",
        level: "W",
        message:
          "Neliels kritums starp dažādu valstu reģistriem nav pierādīta manipulācija - raksti „iespējama odometra korekcija vai datu neatbilstība starp reģistriem; jāpārbauda”.",
        sentence,
      });
    }
  }

  // 1b) Izolēta ievades kļūda nav korekcija un nav jāatkārto vairākos laukos (tikai karodziņš).
  for (const e of facts.suspectedEntryErrors ?? []) {
    const kmSentences = sentences.filter((s) => mentionsKm(s, e.km));
    if (kmSentences.length === 0) continue;
    const asRollback = kmSentences.find((s) => ROLLBACK_CONTEXT_RE.test(s));
    const isMileageField = field.toLowerCase() === "mileage";
    const repeatedElsewhere = (input.otherFieldTexts ?? []).some(
      (o) => o.field !== field && mentionsKm(o.text, e.km),
    );
    if (asRollback || !isMileageField || repeatedElsewhere) {
      push({
        id: "entry_error_as_rollback",
        kind: "entry_error_as_rollback",
        level: "W",
        message: asRollback
          ? `${formatForensicsInt(e.km)} km (${e.date}, ${e.source}) ir izolēta ievades kļūda, ne odometra kritums vai korekcija.`
          : `${formatForensicsInt(e.km)} km (${e.date}) ir izolēta ievades kļūda: drīkst vienu neitrālu teikumu tikai nobraukuma laukā.`,
        sentence: asRollback ?? kmSentences[0]!,
      });
    }
  }

  // 1d) j26: neticams rādījums (piem. 100 km) nav korekcija / kritums. Tikai karodziņš.
  for (const r of facts.implausibleReadings ?? []) {
    const km = r.odometer.replace(/\D/g, "");
    if (!km) continue;
    const kmRe = new RegExp(`(?<!\\d)(?<!\\d[\\s.,])${km}\\s*km\\b`, "i");
    const bad = sentences.find((s) => kmRe.test(s) && ROLLBACK_CONTEXT_RE.test(s));
    if (!bad) continue;
    push({
      id: "entry_error_as_rollback",
      kind: "entry_error_as_rollback",
      level: "W",
      message: `${km} km (${r.date}, ${r.sourceLabel}) ir neticams ievades ieraksts, ne odometra korekcija vai kritums.`,
      sentence: bad,
    });
  }

  // 1e) j26: „posms {valsts}” gadā, kas neietilpst šīs valsts posmā (no reģistru laika līnijas).
  const periods = facts.countryPeriods ?? [];
  if (periods.length > 0) {
    for (const sentence of sentences) {
      if (!COUNTRY_STAY_RE.test(sentence)) continue;
      const years = [...sentence.matchAll(/\b((?:19|20)\d{2})\b/g)].map((m) => Number(m[1]));
      if (years.length === 0) continue;
      for (const [stem, country] of COUNTRY_STEMS) {
        if (!new RegExp(stem, "iu").test(sentence)) continue;
        const own = periods.filter((p) => p.country === country);
        if (own.length === 0) continue;
        const covered = (y: number) =>
          own.some((p) => {
            const fromY = new Date(p.from).getUTCFullYear();
            const toY = p.to == null ? 9999 : new Date(p.to).getUTCFullYear();
            return y >= fromY && y <= toY;
          });
        const outside = years.filter((y) => !covered(y));
        if (outside.length === 0) continue;
        push({
          id: "country_period_mismatch",
          kind: "country_period_mismatch",
          level: "W",
          message: `${country}: ${outside.join(", ")}. gads neietilpst valsts posmā pēc reģistru laika līnijas (${own
            .map((p) => `${p.fromLabel} - ${p.toLabel}`)
            .join("; ")}).`,
          sentence,
        });
      }
    }
  }

  // 1c) CSDD komentārā tikai CSDD km (cita avota rādījums nav CSDD fakts). Tikai karodziņš.
  const focusText = input.focusSourceText ?? (input.sourceBlocks && isCsddFocus(field, input.focusSourceLabel)
    ? csddKmHaystack(input.sourceBlocks)
    : null);
  if (focusText != null && isCsddFocus(field, input.focusSourceLabel)) {
    const csddKms = new Set(extractKmLikeNumbers(focusText));
    for (const km of kmNumbers(text)) {
      if (csddKms.has(km)) continue;
      push({
        id: `csdd_foreign_mileage_${km}`,
        kind: "csdd_foreign_mileage",
        level: "W",
        message: `${formatForensicsInt(km)} km nav CSDD datos - CSDD komentārā tikai CSDD rādījumi.`,
        sentence: sentences.find((s) => mentionsKm(s, km)) ?? sentences[0]!,
      });
    }
  }

  // 2) Īpašnieki vs maiņas; pirmā reģistrācijas valsts.
  const ownerMentions = [...text.matchAll(OWNER_COUNT_RE)].map((m) => Number(m[1]));
  const changeMentions = [...text.matchAll(OWNER_CHANGE_RE)].map((m) => Number(m[1]));
  if (facts.owners.totalCount > 0) {
    for (const n of ownerMentions) {
      if (n !== facts.owners.totalCount && (facts.owners.latviaOwners == null || n !== facts.owners.latviaOwners)) {
        // FABLE v3: „7 īpašnieki ārvalstu posmā” = kopā 11 - LV 4 - patiess, ne kļūda.
        if (isForeignOwnerShareMention(sentences, n, facts.owners.totalCount, facts.owners.latviaOwners)) continue;
        if (isCountryOwnerShareMention(sentences, n, facts.owners.noteLine)) continue;
        push({
          id: "owner_count",
          kind: "owner_count",
          level: "E",
          message: `Teksts saka ${n} īpašniekus, kanoniskā lapa: ${facts.owners.totalCount}${facts.owners.latviaOwners != null ? ` (LV ${facts.owners.latviaOwners})` : ""}.`,
          sentence: firstMatchingSentence(sentences, new RegExp(`${n}\\s+īpašniek`, "i")),
        });
      }
    }
    for (const n of changeMentions) {
      const expectedTotal = facts.owners.changeCount;
      const expectedLv = facts.owners.latviaChanges;
      if (n !== expectedTotal && (expectedLv == null || n !== expectedLv)) {
        push({
          id: "owner_changes",
          kind: "owner_changes",
          level: "E",
          message: `Teksts saka ${n} īpašnieku maiņas; N īpašnieki = N-1 maiņas (lapā maiņas: ${expectedTotal}${expectedLv != null ? `, LV ${expectedLv}` : ""}).`,
          sentence: firstMatchingSentence(sentences, new RegExp(`${n}\\s+īpašnieku\\s+maiņ`, "i")),
        });
      }
    }
  }
  for (const n of ownerMentions) {
    if (changeMentions.includes(n) && n > 0) {
      push({
        id: "owner_changes_eq_owners",
        kind: "owner_changes",
        level: "E",
        message: `${n} īpašnieki nevar būt ${n} maiņas (jābūt ${n - 1}).`,
        sentence: firstMatchingSentence(sentences, new RegExp(`${n}\\s+īpašniek`, "i")),
      });
    }
  }

  const countryLv = facts.firstReg.countryLv.toLowerCase();
  const iso = (facts.firstReg.countryIso || "").toUpperCase();
  const originDe = countryLv.includes("vācij") || iso === "DE";
  const originLv = countryLv.includes("latvij") || iso === "LV";
  // 26.11: 1. reģistrācijas valsts nav zināma, bet CSDD iepriekšējā valsts ir ārvalsts - auto nav pirmoreiz reģistrēts Latvijā.
  const prevLv = (facts.firstReg.csddPreviousCountryLv ?? "").trim();
  const prevForeign = !iso && Boolean(prevLv) && !/latvij/i.test(prevLv);
  const originForeign = originDe || (Boolean(iso) && iso !== "LV") || prevForeign;
  // 24.11 audits: sadaļu virsraksti («Pirmā reģistrācija Latvijā un TA») nav apgalvojumi.
  const firstRegLvSentence = sentences.find(
    (s) => FIRST_REG_LV_RE.test(s) && !looksLikeHeading(s) && !CONDITIONAL_RE.test(s) && !isHypotheticalNegationSentence(s),
  );
  if (originForeign && firstRegLvSentence) {
    push({
      id: "first_reg_country",
      kind: "first_reg_country",
      level: "E",
      message: prevForeign
        ? `Auto pirms Latvijas bijis ārvalstīs (CSDD: ${prevLv}), teksts saka, ka pirmā reģistrācija ir Latvijā.`
        : `Pirmā reģistrācija / izcelsme lapā ir ${facts.firstReg.countryLv || iso || "DE"}, teksts saka Latviju.`,
      sentence: firstRegLvSentence,
    });
  }
  if (originLv && !originDe && FIRST_REG_DE_RE.test(text) && !/pēc\s+importa|latvijā\s+reģistrēta/i.test(text)) {
    push({
      id: "first_reg_country",
      kind: "first_reg_country",
      level: "E",
      message: `Pirmā reģistrācija lapā ir ${facts.firstReg.countryLv || "LV"}, teksts saka Vāciju kā pirmo reģistrāciju.`,
      sentence: firstMatchingSentence(sentences, FIRST_REG_DE_RE),
    });
  }

  // 3) Nav negadījumu / nav atsaukumu pret lapu.
  // FABLE v3: „CSDD / vietēju CSNg ierakstu nav” ir patiess, ja visi ieraksti ir no ārvalstu avotiem.
  const localIncidentRows =
    facts.incidents.filter((r) => isLocalIncidentSource(r.sourceLabel, r.country)).length +
    (facts.damageEvidence?.rows ?? []).filter((r) => isLocalIncidentSource(r.sourceLabel, "")).length;
  const trueLocalClaim = (s: string) => localIncidentRows === 0 && isLocalRegistryScopedSentence(s);
  // 24.11 audits: ja teikums nosauc avotu («AutoDNA», «LTAB», «šajā avotā»), pārbauda tikai pret šī avota rindām.
  const scopedRowCount = (s: string): number | null => {
    // 27.12 (Multivan): avota komentārs («Negadījumu ieraksti nav atrasti.» CARFAX laukā) runā par šo avotu.
    const scope = sentenceSourceScope(s, input.focusSourceLabel) ?? ownSourceScope(s, field, input.focusSourceLabel);
    if (!scope) return null;
    const labels = [
      ...facts.incidents.map((r) => r.sourceLabel),
      ...(facts.damageEvidence?.rows ?? []).map((r) => r.sourceLabel),
    ];
    return labels.filter((l) => scope.some((re) => re.test(l))).length;
  };
  const scopeClean = (s: string) => scopedRowCount(s) === 0;
  const noAccidentSentence = sentences.find(
    (s) => NO_ACCIDENT_RE.test(s) && !NARROWED_DAMAGE_ABSENCE_RE.test(s) && !trueLocalClaim(s) && !scopeClean(s) && !isNegationExempt(s) && !looksLikeHeading(s),
  );
  if (facts.incidents.length > 0 && noAccidentSentence && !/neizslēdz|bez\s+fizisk/i.test(noAccidentSentence)) {
    push({
      id: "no_accidents_claim",
      kind: "no_accidents_claim",
      level: "E",
      message: `Teksts saka, ka negadījumu nav, bet lapā ir ${facts.incidents.length} rinda(-s).`,
      sentence: noAccidentSentence,
    });
  }
  // 3b) j26: bojājumi IR (arī bez summas) - „nav bojājumu/atlīdzību” ir kļūda; „neizslēdz” neattaisno.
  const damageTotal = facts.damageEvidence?.total ?? 0;
  if (damageTotal > 0) {
    const bad = sentences.find(
      (s) =>
        // „Zādzības vai pilnīga zaudējuma ierakstu nav” runā par statusu, ne par bojājumiem.
        NO_DAMAGE_RE.test(s.replace(TOTAL_LOSS_STATUS_RE, " ")) &&
        !trueLocalClaim(s) &&
        !scopeClean(s) &&
        !isNegationExempt(s) &&
        !NARROWED_DAMAGE_ABSENCE_RE.test(s) &&
        !looksLikeHeading(s) &&
        !AMOUNT_ONLY_RE.test(s) &&
        !DAMAGE_UNCERTAIN_RE.test(s) &&
        !DAMAGE_POSITIVE_RE.test(s),
    );
    if (bad) {
      push({
        id: "no_damage_claim",
        kind: "no_damage_claim",
        level: "E",
        message: `Teksts saka, ka bojājumu / negadījumu nav, bet atskaitē ir ${facts.reportIncidentCount > 0 ? facts.reportIncidentCount : damageTotal} bojājumu ieraksts(-i) (arī bez summas). Min tos ar avotu un datumu.`,
        sentence: bad,
      });
    }
  }
  // 3a') Kopējais negadījumu skaits kopsavilkumā/riskos/apskatē = kopsavilkuma kartītei (nesummēt avotus).
  if (facts.reportIncidentCount > 0 && field && CROSS_SOURCE_FIELDS.has(field)) {
    for (const m of text.matchAll(INCIDENT_TOTAL_RE)) {
      const n = parseLvCountWord(m[1]!);
      if (n == null || n <= facts.reportIncidentCount) continue;
      push({
        id: `incident_total_${n}`,
        kind: "incident_count",
        level: "E",
        message: `Teksts saka ${n} bojājumu/negadījumu ierakstus, atskaites kopsavilkumā: ${facts.reportIncidentCount}. Avotu rindas nesummē - viens notikums var būt vairākos avotos.`,
        sentence: sentences.find((x) => x.includes(m[0])) ?? m[0],
      });
    }
  }
  // 3c) j26: „nav nevienas kārbas apkopes”, bet dīlera skaitos ir > 0.
  for (const c of facts.dealerComponentCounts ?? []) {
    if (c.dates.length === 0) continue;
    const mention = dealerCountMentionSource(c.label);
    const bad = sentences.find((s) => {
      if (!negatesDealerComponent(s, mention) || DAMAGE_UNCERTAIN_RE.test(s) || isNegationExempt(s)) return false;
      // 28.11 (Nils, WBA5K71000D296408): teikums par laika posmu bez maiņas („no šī ieraksta līdz …
      // pagājuši 53 mēneši bez fiksētas eļļas maiņas”) nenoliedz iepriekšējās maiņas.
      if (DEALER_GAP_SENTENCE_RE.test(s)) return false;
      // 04.12 (Nils): teikums par VIENU konkrētu ierakstu («07.08.2019 … remonta ieraksts bez norādes par eļļas
      // maiņu») nenoliedz pārējās maiņas - pretruna tikai, ja tas pats datums ir eļļas maiņu sarakstā.
      if (isSingleRecordScopedSentence(s, c.dates)) return false;
      // 24.11 audits: teikums par periodu - pretruna tikai, ja dīlera datumi šajā periodā ir.
      const yf = sentenceYearFilter(s);
      if (yf && !c.dates.some((d) => {
        const y = yearOfLoose(d);
        return y != null && yf(y);
      })) return false;
      // Teikums nosauc citu avotu (ne dīleri) - dīlera skaiti uz to neattiecas.
      const scope = sentenceSourceScope(s, null);
      if (scope && !scope.some((re) => re.test("dīleris"))) return false;
      return true;
    });
    if (!bad) continue;
    // Teikums ar periodu („pēc 2021”) var būt patiess - tikai karodziņš.
    const periodScoped = /\b(?:pēc|kopš|līdz|no)\s+(?:\d{1,2}\.\d{1,2}\.)?(?:19|20)\d{2}/i.test(bad);
    push({
      id: "negated_fact",
      kind: "negated_fact",
      level: periodScoped ? "W" : "E",
      message: `Teksts saka, ka „${c.label.toLowerCase()}” nav, bet dīlera datos ir ${c.dates.length} (${c.dates.join(", ")}).`,
      sentence: bad,
    });
  }
  // 27.11: teikuma līmenī (ne viss teksts) - hipotētisks teikums neattaisno un neapsūdz citu teikumu.
  const noRecallSentence =
    facts.recallCodes.length > 0 && !/jāpārbauda|izpild/i.test(text)
      ? sentences.find((s) => NO_RECALL_RE.test(s) && !/jāpārbauda|izpild/i.test(s) && !isNegationExempt(s))
      : undefined;
  if (noRecallSentence) {
    push({
      id: "no_recalls_claim",
      kind: "no_recalls_claim",
      level: "E",
      message: `Teksts saka, ka atsaukumu nav, bet datos ir: ${facts.recallCodes.join(", ")}.`,
      sentence: noRecallSentence,
    });
  }

  // 4) Atsaukuma kodi, kuru nav datos / lapā.
  const known = new Set(facts.recallCodes.map((c) => c.toUpperCase()));
  for (const code of extractCampaignCodes(text)) {
    if (known.has(code) || facts.sourceHaystack.toUpperCase().includes(code)) continue;
    push({
      id: "unsourced_recall_code",
      kind: "unsourced",
      level: "W",
      message: `Atsaukuma/kampaņas kods ${code} nav pasūtījuma datos vai kanoniskajā lapā.`,
      sentence: sentences.find((s) => s.toUpperCase().includes(code)) ?? code,
    });
  }

  // 5) Iekšējās noplūdes frāzes.
  for (const leak of LEAK_PHRASES) {
    if (!leak.re.test(text)) continue;
    push({
      id: leak.id,
      kind: "leak_phrase",
      level: "W",
      message: `Iekšēja frāze „${leak.label}” klienta tekstā.`,
      sentence: firstMatchingSentence(sentences, leak.re),
    });
  }

  // 5b) 23.11: „liegumu nav” bez avota - e.csdd tekstā sadaļas „Aizliegumi” nav, tātad nav pārbaudīts.
  if ((facts.csddSignalLines ?? []).includes(CSDD_RESTRICTIONS_NOT_CHECKED_LINE)) {
    const bad = sentences.find(
      (s) => NO_RESTRICTIONS_CLAIM_RE.test(s) && !/nav\s+pārbaudīt/i.test(s) && !isFactCheckExemptSentence(s),
    );
    if (bad) {
      push({
        id: "unsourced_no_restrictions",
        kind: "unsourced",
        level: "W",
        message:
          "Teksts saka, ka liegumu / aizliegumu nav, bet e.csdd tekstā sadaļas „Aizliegumi” nav - tas nav pārbaudīts. Teikums jāizņem vai jāraksta „nav pārbaudīts”.",
        sentence: bad,
      });
    }
  }

  // 5c) 25.11: PROVIN dod ieteikumus, lēmumu pieņem klients - pirkuma verdikta vārdi klienta tekstā.
  for (const hit of findPurchaseVerdictHits(text)) {
    const needle = hit.match.toLowerCase();
    push({
      id: hit.code,
      kind: "purchase_verdict",
      level: "W",
      message: `Pirkuma verdikts „${hit.match}” - PROVIN dod ieteikumus, lēmumu pieņem klients.`,
      sentence: sentences.find((x) => x.toLowerCase().includes(needle)) ?? hit.match,
    });
  }

  // 5d) 09.12 (Nils): «noņemts no uzskaites» nav «izvests» - «izvests / eksportēts» tikai, ja avots to saka.
  for (const bad of findExportClaimsWithoutEvidence(text, facts.sourceHaystack)) {
    push({
      id: "deregistered_as_export",
      kind: "unsourced",
      message: "Avotos nav eksporta ieraksta - raksti «noņemts no uzskaites», ne «izvests / eksportēts» (Nils 09.12).",
      sentence: bad,
    });
  }

  // 6) atsavināšanai, ja nav avotā.
  if (ATSAVINASANAI_RE.test(text) && !ATSAVINASANAI_RE.test(facts.sourceHaystack)) {
    push({
      id: "atsavinasanai",
      kind: "atsavinasanai",
      level: "W",
      message: "Vārds „atsavināšanai” nav avota datos.",
      sentence: firstMatchingSentence(sentences, ATSAVINASANAI_RE),
    });
  }

  // 7) Precīzi datumi / mēneši, kuru nav datos.
  const dayDates = text.match(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g) ?? [];
  for (const d of dayDates) {
    if (haystackHasDate(facts.dateHaystack, d)) continue;
    push({
      id: "unsourced_date",
      kind: "unsourced_date",
      level: "W",
      message: `Datums ${d} nav avota datos / kanoniskajā lapā.`,
      sentence: sentences.find((s) => s.includes(d)) ?? d,
    });
  }
  const monthRe =
    /(20\d{2})\.\s*gada\s+(?:(\d{1,2})\.\s*)?(janvār|februār|mart|aprīl|maij|jūnij|jūlij|august|septembr|oktobr|novembr|decembr)/gi;
  let mm: RegExpExecArray | null;
  while ((mm = monthRe.exec(text))) {
    const year = mm[1]!;
    const monthLv = mm[3]!;
    const month = LV_MONTHS[monthLv] ?? "";
    const day = mm[2];
    if (day) {
      const token = `${day}.${month}.${year}`;
      if (haystackHasDate(facts.dateHaystack, token)) continue;
    } else if (haystackHasMonthYear(facts.dateHaystack, year, month, monthLv)) {
      continue;
    }
    push({
      id: "unsourced_date",
      kind: "unsourced_date",
      level: "W",
      message: `Laiks „${mm[0]}” nav avota datos / kanoniskajā lapā.`,
      sentence: sentences.find((s) => s.includes(mm![0]!)) ?? mm[0]!,
    });
  }

  // 8) Km pret lapu. 24.11 audits: salīdzina ar VISĀM nobraukuma rindām (±1 500 km vai ±2 %), ne tikai jaunāko;
  // «km gadā», intervāli, diapazoni un datēti vēsturiski rādījumi nav pretruna. Paliek info, ja nav skaidras pretrunas.
  if (facts.latestKm != null) {
    const allowed = [
      facts.latestKm,
      ...(facts.mileageKms ?? []),
      ...facts.rollbacks.flatMap((r) => [r.fromKm, r.toKm, r.minDropKm]),
      // 02.12 (Nils): deterministiskā odometra korekcija (pierādāmā, aprēķinātā, aplēstais faktiskais).
      ...odometerCorrectionKms(facts.odometerCorrection),
      ...facts.incidents
        .map((r) => Number.parseInt(r.lossAmount.replace(/\s/g, ""), 10))
        .filter((n) => Number.isFinite(n)),
    ];
    for (const sentence of sentences) {
      if (KM_RATE_OR_RANGE_RE.test(sentence)) continue;
      for (const km of kmNumbers(sentence)) {
        if (allowed.some((a) => kmClose(a, km))) continue;
        if (km === facts.owners.totalCount) continue;
        if (Math.abs(km - facts.latestKm) <= 25_000 || km <= 10_000) continue;
        const current = KM_CURRENT_CLAIM_RE.test(sentence);
        if (!current && sentenceHasRowDate(sentence, facts.mileageDates ?? [])) continue;
        // 04.12 (A10): starpība starp diviem rādījumiem (posma nobraukums) nav rādījums.
        if (!current && isDerivedKmDifference(km, sentence, facts.mileageReadings ?? [], facts.latestKm)) continue;
        push({
          id: "km_mismatch",
          kind: "contradiction",
          level: current ? "W" : "I",
          message: `Nobraukums ${formatForensicsInt(km)} km neatbilst nevienam avota rādījumam (jaunākais ${formatForensicsInt(facts.latestKm)} km).`,
          sentence,
        });
      }
    }
  }

  // 8a) 01.12 (A10): aprēķināts noskrējiens (posms / starpība / kritums) nav rādījums - to ar rādījumiem
  // nesalīdzina (augstāk izlaists). Vienīgā drošā pārbaude: aprēķins nevar pārsniegt jaunāko rādījumu.
  if (facts.latestKm != null) {
    const maxKm = Math.max(facts.latestKm, ...(facts.mileageKms ?? []));
    for (const sentence of sentences) {
      if (isFactCheckExemptSentence(sentence)) continue;
      for (const km of extractComputedDistanceKms(sentence)) {
        if (km <= maxKm + Math.max(1500, maxKm * 0.02)) continue;
        // 02.12: aplēstais faktiskais nobraukums pēc korekcijas drīkst pārsniegt rādījumus (tas ir aprēķins).
        if (odometerCorrectionKms(facts.odometerCorrection).some((a) => kmClose(a, km))) continue;
        push({
          id: "computed_km_exceeds_total",
          kind: "contradiction",
          level: "W",
          message: `Aprēķinātais noskrējiens ${formatForensicsInt(km)} km ir lielāks par lielāko avota rādījumu (${formatForensicsInt(maxKm)} km).`,
          sentence,
        });
      }
    }
  }

  // 8b) 24.11 audits #2: sludinājuma km nosaukts par jaunāko / reģistrēto rādījumu.
  const lm = facts.listingMileage;
  if (lm && facts.latestKm != null && Math.abs(lm.km - facts.latestKm) > 1_500) {
    const listingKmRe = new RegExp(`(?<!\\d)${formatForensicsInt(lm.km).replace(/\s/g, "[\\s\\u00a0]?")}\\s*km`, "i");
    for (const sentence of sentences) {
      if (!listingKmRe.test(sentence)) continue;
      if (!/jaunāk|pēdēj|reģistrēt|fiksēt|apstiprināt|csdd|tehniskās\s+apskates/iu.test(sentence)) continue;
      // Teikums, kas pats saka «sludinājumā», ir pareizs, ja vien sludinājuma km nav tieši nosaukts par jaunāko / reģistrēto.
      const kmSrc = listingKmRe.source;
      const qualifiedRe = new RegExp(`(?:jaunāk|pēdēj|reģistrēt|fiksēt)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}${kmSrc}`, "iu");
      if (/sludinājum/iu.test(sentence) && !qualifiedRe.test(sentence) && !/atbilst\s+(?:jaunākajam|pēdējam)/iu.test(sentence)) continue;
      push({
        id: "listing_km_as_latest",
        kind: "contradiction",
        level: "W",
        message: `${formatForensicsInt(lm.km)} km ir tikai sludinājumā (${lm.date}); jaunākais apstiprinātais rādījums ir ${formatForensicsInt(facts.latestKm)} km.`,
        sentence,
      });
    }
  }

  // 9) Starp laukiem: tas pats auto, dažādi īpašnieku skaiti / negadījumu skaiti.
  for (const other of input.otherFieldTexts ?? []) {
    if (!other.text.trim() || other.field === field) continue;
    const otherOwners = [...other.text.matchAll(OWNER_COUNT_RE)].map((m) => Number(m[1]));
    const theseOwners = ownerMentions;
    if (theseOwners.length && otherOwners.length) {
      const a = theseOwners[0]!;
      const b = otherOwners[0]!;
      if (a !== b && facts.owners.totalCount > 0) {
        push({
          id: "cross_field_owners",
          kind: "owner_count",
          level: "W",
          message: `Šis lauks saka ${a} īpašniekus, „${other.label}” saka ${b}.`,
          sentence: firstMatchingSentence(sentences, new RegExp(`${a}\\s+īpašniek`, "i")),
        });
      }
    }
  }

  flags.sort(compareFactCheckLevel);
  return flags;
}

export function mergeFactCheckFlags(primary: FactCheckFlag[], extra: FactCheckFlag[]): FactCheckFlag[] {
  const seen = new Set(primary.map(flagKey));
  const out = [...primary];
  for (const f of extra) {
    const k = flagKey(f);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(f);
  }
  out.sort(compareFactCheckLevel);
  return out;
}

function parseSpacedInt(raw: string): number {
  return Number(raw.replace(/\s/g, "")) || 0;
}

const EMPTY_TA = {
  level: "none" as const,
  lastInspectionDate: null,
  lastInspectionAgeDays: null,
  nextInspectionDate: null,
  nextInspectionValid: false,
  kmSinceInspection: null,
  ratingLevel: null,
  maxDefectLevel: null,
  ratingLabel: "",
  vehicleAgeYears: null,
  minorDefectOnOlderCar: false,
  coveredGroups: [] as const,
};

/**
 * Izvelk kanonisko lapu no ✨ user prompta (P12). Bez maksas.
 */
function csddKmHaystack(blocks: import("@/lib/admin-source-blocks").WorkspaceSourceBlocks): string {
  const csdd = blocks.csdd;
  if (!csdd) return "";
  return [
    ...(csdd.mileageHistory ?? []).map((r) => r.odometer),
    JSON.stringify(csdd),
  ].join("\n");
}

export function extractCanonicalFactsFromPrompt(prompt: string): CanonicalFacts | null {
  const t = prompt ?? "";
  const re = new RegExp(
    `=== ${CANONICAL_FACTS_HEADER} ===([\\s\\S]*?)=== BEIGAS ${CANONICAL_FACTS_HEADER} ===`,
  );
  const m = t.match(re);
  if (!m) return null;
  const sheet = m[1] ?? "";
  const totalCount = Number(sheet.match(/- Skaits:\s*(\d+)/)?.[1] ?? 0);
  const changeCount = Number(sheet.match(/- Maiņas:\s*(\d+)/)?.[1] ?? 0);
  const lv = sheet.match(/- Latvijā:\s*(\d+)\s+īpašniek/);
  const firstRegLine = sheet.match(/Pirmā reģistrācija:\s*([^\n]+)/)?.[1] ?? "";
  const date = firstRegLine.split("|")[0]?.trim() ?? "";
  const countryLv =
    firstRegLine.match(/izcelsmes valsts:\s*([^(|]+)/)?.[1]?.trim().replace(/\s+$/, "") ?? "";
  const countryIso = firstRegLine.match(/\(([A-Z]{2})\)/)?.[1] ?? "";
  const latestKmRaw = sheet.match(/Jaunākais rādījums:\s*([\d\s]+)\s*km/)?.[1];
  const rollbacks = [...sheet.matchAll(
    /- Kritums:\s+(\S+)\s+([\d\s]+?)\s+km(?:\s+\(([^)\n]*)\))?\s+[→-]\s+(\S+)\s+([\d\s]+?)\s+km(?:\s+\(([^)\n]*)\))?;\s+minimums\s+([\d\s]+?)\s+km/g,
  )].map((row) => {
    const minDropKm = parseSpacedInt(row[7] ?? "0");
    const line = sheet.slice(row.index ?? 0).split("\n")[0] ?? "";
    return {
      ...(line.includes(CROSS_COUNTRY_CAUTIOUS_DROP_MARKER) ? { crossCountryCautious: true } : {}),
      fromDate: row[1] ?? "",
      toDate: row[4] ?? "",
      fromKm: parseSpacedInt(row[2] ?? "0"),
      toKm: parseSpacedInt(row[5] ?? "0"),
      fromSource: row[3] ?? "",
      toSource: row[6] ?? "",
      gapDays: 0,
      minDropKm,
      previousKmPerDay: null,
      previousRateClass: null,
      ceilingAdditionalKm: null,
      maxDropKm: minDropKm,
    };
  });
  const suspectedPrefix = SUSPECTED_ENTRY_ERROR_LINE_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const suspectedEntryErrors = [...sheet.matchAll(
    new RegExp(`- ${suspectedPrefix}:\\s*([^,\\n]+),\\s*([\\d\\s]+?)\\s*km,\\s*([^\\n]+)`, "g"),
  )].map((row) => ({
    date: row[1]!.trim(),
    km: parseSpacedInt(row[2] ?? "0"),
    source: row[3]!.trim(),
  }));
  const incidentCount = Number(sheet.match(/Negadījumi \/ zaudējumi(?: pa avotiem)?:\s*(\d+)/)?.[1] ?? 0);
  const damageTotal = Number(
    sheet.match(/(?:Bojājumi \(visi avoti[^)]*\)|Bojājumu avotu ieraksti \([^)]*\)):\s*(\d+)/)?.[1] ?? 0,
  );
  const reportIncidentCount = Number(sheet.match(/Negadījumi atskaitē \([^)]*\):\s*(\d+)/)?.[1] ?? 0);
  const recallLine = sheet.match(/Atsaukumi \/ kampaņu kodi datos:\s*([^\n]+)/)?.[1] ?? "";
  const recallCodes = /nav fiksētu/i.test(recallLine)
    ? []
    : recallLine
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s && !/^nav/i.test(s));
  const maxRollbackDropKm = rollbacks.reduce((n, b) => Math.max(n, b.minDropKm), 0);
  const facts: CanonicalFacts = {
    vin: sheet.match(/VIN:\s*(\S+)/)?.[1] ?? "",
    makeModel: sheet.match(/Marka\/modelis:\s*([^|]+)/)?.[1]?.trim() ?? "",
    year: sheet.match(/Gads:\s*(\S+)/)?.[1] ?? "",
    owners: {
      totalCount,
      noteLine: "",
      changeCount,
      latviaOwners: lv ? Number(lv[1]) : null,
      latviaChanges: lv ? Math.max(0, Number(lv[1]) - 1) : null,
    },
    firstReg: {
      date: date === "datums nav" ? "" : date,
      countryRaw: countryLv,
      countryLv,
      countryIso,
    },
    latestKm: latestKmRaw ? parseSpacedInt(latestKmRaw) : null,
    listingMileage: (() => {
      const m = sheet.match(/Sludinājumā norādīts:\s*([\d\s]+?)\s*km\s*\(([^)\n]*)\)/);
      if (!m) return null;
      const km = parseSpacedInt(m[1] ?? "0");
      const latest = latestKmRaw ? parseSpacedInt(latestKmRaw) : null;
      return { date: (m[2] ?? "").split(",")[0]!.trim(), km, source: "", diffFromConfirmedKm: latest != null ? km - latest : null };
    })(),
    // Promptā ir visi avotu dati - visi km lieluma skaitļi ir „avota rādījumi”.
    mileageKms: extractKmLikeNumbers(t).filter((n) => n >= 1000 && n < 2_000_000),
    rollbacks,
    suspectedEntryErrors,
    csddUndatedOdometer: null,
    odometerAnomaly: /Forenzikas karogs[^:\n]*:\s*JĀ/i.test(sheet),
    carverticalMileageWarning: /CarVertical nobraukuma brīdinājums:\s*JĀ/i.test(sheet),
    maxRollbackDropKm,
    incidents: Array.from({ length: incidentCount }, (_, i) => ({
      date: "",
      lossAmount: "",
      country: "",
      sortableTime: 0,
      sourceOrder: i,
      sourceLabel: `rinda ${i + 1}`,
    })),
    reportIncidentCount,
    damageEvidence: {
      rows: [],
      total: damageTotal,
      withoutAmountCount: 0,
      hasDealerBodyOrGlassWork: false,
    },
    totalLoss: false,
    alertBannerTexts: [],
    dealerComponentCounts: parseDealerComponentCountsFromSheet(sheet),
    implausibleReadings: [...sheet.matchAll(/- Izlaists neticams rādījums[^:\n]*:\s*([^,\n]+),\s*(\d+)\s*km,\s*([^\n]+)/g)].map(
      (m, i) => ({
        date: m[1]!.trim(),
        odometer: m[2]!,
        country: "",
        sourceLabel: m[3]!.trim(),
        sourceOrder: i,
        sortableTime: 0,
      }),
    ),
    countryPeriods: parseCountryPeriodsFromSheet(sheet),
    registryStatusLines: [],
    csddSignalLines: sheet.includes(CSDD_RESTRICTIONS_NOT_CHECKED_LINE) ? [CSDD_RESTRICTIONS_NOT_CHECKED_LINE] : [],
    drivetrain: (() => {
      // „(oficiālais reģistrs X, prioritāte …)” vai „(avots ražotāja katalogs (OneAuto), prioritāte …)”.
      const HEAD = String.raw`Piedziņa \((?:oficiālais reģistrs|oficiālais avots|avots) (.+?), prioritāte[^:]*\):\s*`;
      const dm = sheet.match(new RegExp(`${HEAD}(\\d)\\s+dzenoš`));
      if (dm) return { drivenAxles: Number(dm[2]), awd: false, sourceLabel: dm[1]!.trim() };
      const am = sheet.match(new RegExp(`${HEAD}pilnpiedziņa\\s*\\((\\d)`));
      return am ? { drivenAxles: Number(am[2]), awd: true, sourceLabel: am[1]!.trim() } : null;
    })(),
    ta: EMPTY_TA,
    dealerRowsLv: "",
    dealerCampaigns: [],
    recallCodes,
    listingSummary: "",
    photoSummary: "",
    dateHaystack: sheet,
    sourceHaystack: t,
    sheet,
  };
  return facts;
}

/** „Dīlera darbu skaiti” rindas no faktu lapas teksta. */
export function parseDealerComponentCountsFromSheet(sheet: string): Array<{ label: string; dates: string[] }> {
  const head = sheet.indexOf("Dīlera darbu skaiti");
  if (head < 0) return [];
  const out: Array<{ label: string; dates: string[] }> = [];
  for (const line of sheet.slice(head).split("\n").slice(1)) {
    const m = line.match(/^- ([^:]+):\s*(\d+)\s*\(([^)]*)\)/);
    if (!m) break;
    out.push({ label: m[1]!.trim(), dates: m[3]!.split(",").map((d) => d.trim()).filter(Boolean) });
  }
  return out;
}

/** „Valstu posmi” rindas no faktu lapas teksta. */
export function parseCountryPeriodsFromSheet(sheet: string): RegistryCountryPeriod[] {
  const head = sheet.indexOf("Valstu posmi");
  if (head < 0) return [];
  const toMs = (label: string): number | null => {
    const m = label.match(/^(\d{2})\.(\d{4})$/);
    return m ? Date.UTC(Number(m[2]), Number(m[1]) - 1, 1) : null;
  };
  const out: RegistryCountryPeriod[] = [];
  for (const line of sheet.slice(head).split("\n").slice(1)) {
    const m = line.match(/^- (\d{2}\.\d{4}) - (\d{2}\.\d{4}|\.\.\.) (\S+) \(([^)]*)\)/);
    if (!m) break;
    const from = toMs(m[1]!);
    if (from == null) continue;
    out.push({ country: m[3]!, from, to: toMs(m[2]!), fromLabel: m[1]!, toLabel: m[2]!, basis: m[4]! });
  }
  return out;
}
