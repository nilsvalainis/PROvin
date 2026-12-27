/**
 * Bojājumu smaguma klase un summu veids KODĀ (likumi kā formulas, 3. daļa, 22.12.2026).
 *
 * Klases ir tās pašas, ko kopsavilkuma likums prasa vārdos (`AI_DAMAGE_WEIGHED_SENTENCE_RULES`): kosmētiski /
 * vidēja apjoma / skar nesošās daļas; pilnīgs zaudējums - atsevišķi. «Nesošās daļas» tikai pēc apraksta, nekad pēc summas.
 *
 * Summu veids: LTAB = apdrošināšanas atlīdzība, izsoles tāme = remonta aplēse, pārējie = zaudējumu aplēse. Tos nejauc un nesummē.
 *
 * Tīrs fails (klients + serveris).
 */
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import type { CanonicalFacts } from "@/lib/canonical-facts-sheet";
import { isCcVinRepairEstimateText } from "@/lib/cc-vin-damage-text";
import { isHypotheticalNegationSentence } from "@/lib/fact-check-context";
import { lawSentencesOf } from "@/lib/law-text-guards";
import { parseLossAmountEurBounds } from "@/lib/loss-amount-format";
import { COSMETIC_MAX_EUR } from "@/lib/report-closing-sentence";

export type DamageSeverity = "unknown" | "cosmetic" | "medium" | "structural" | "total_loss";

export const DAMAGE_SEVERITY_LV: Record<DamageSeverity, string> = {
  unknown: "smagums nav zināms",
  cosmetic: "neliels, kosmētisks",
  medium: "vidēja apjoma",
  structural: "skar nesošās daļas / drošības sistēmas",
  total_loss: "pilnīgs zaudējums",
};
const RANK: Record<DamageSeverity, number> = { unknown: 0, cosmetic: 1, medium: 2, structural: 3, total_loss: 4 };

const TOTAL_LOSS_RE = /total\s*loss|totalschaden|pilnīg\p{L}*\s+zaudējum|norakst[iī]t|norakstīšan|bojāej/iu;
const STRUCTURAL_RE =
  /nesoš|(?<!\p{L})rām(?:is|ja|im|i)(?!\p{L})|lonžeron|statn|drošības\s+spilven|airbag|apgāz|rollover|applūd|flood|ugunsgrēk|(?<!\p{L})(?:fire|burn)(?!\p{L})|struktur|structural|šasij|(?<!\p{L})frame(?!\p{L})|noņemts\s+no\s+reģistra\s+bojājuma/iu;

/** Bez summas «kosmētisks» tikai tad, ja to saka apraksts; «Front End» izsolē var būt jebkas - paliek «nav zināms». */
const MINOR_DESCRIPTION_RE = /skrāp|scratch|iespiedum|(?<!\p{L})dents?(?!\p{L})|kosmēt|cosmetic|spogul|mirror|vējstikl|windscreen|windshield/iu;

/** «14 000 €» -> 14000; `parseLossAmountEurBounds` vienu summu ar tūkstošu atstarpi neatšķir no divām summām. */
function amountBounds(raw: string | null | undefined): { lo: number; hi: number } | null {
  return parseLossAmountEurBounds((raw ?? "").replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, "$1"));
}

const NEGATED_RE = /(?<!\p{L})(?:nav|nebija|netika|bez|neviens|not|no|non|never|without|nicht|kein\p{L}*|ohne)(?!\p{L})/iu;

/** Viena ieraksta klase pēc apraksta un summas (diapazonam - augšējā robeža). */
export function damageSeverityOf(row: { descriptionLv?: string; amount?: string }): DamageSeverity {
  const desc = row.descriptionLv ?? "";
  // Noliegta daļa («spilveni nav nostrādājuši», «Not a total loss») nav bojājums; durvju / loga rāmis nav nesošā daļa.
  const affirmed = desc
    .split(/[.;,\n]|\s-\s/)
    .filter((c) => !NEGATED_RE.test(c))
    .join(". ")
    .replace(/(?:durvju|loga|logu|stikla|lūkas|numura\p{L}*|door|window|licen[cs]e\s+plate)\s+(?:rām\p{L}*|frame)/giu, " ");
  if (TOTAL_LOSS_RE.test(affirmed)) return "total_loss";
  if (STRUCTURAL_RE.test(affirmed)) return "structural";
  const hi = amountBounds(row.amount)?.hi ?? 0;
  if (hi > COSMETIC_MAX_EUR) return "medium";
  if (hi > 0 || MINOR_DESCRIPTION_RE.test(desc)) return "cosmetic";
  return "unknown";
}

export type DamageSeverityEntry = { year: string; severity: DamageSeverity };
export type DamageSeverityFacts = {
  /** Smagākā klase katrā gadā (viens notikums vairākos avotos = viens gads). */
  byYear: DamageSeverityEntry[];
  worst: DamageSeverity;
};

export function damageSeverityFacts(facts: Pick<CanonicalFacts, "damageEvidence" | "totalLoss">): DamageSeverityFacts {
  const years = new Map<string, DamageSeverity>();
  let worst: DamageSeverity = facts.totalLoss ? "total_loss" : "unknown";
  for (const r of facts.damageEvidence.rows) {
    const severity = damageSeverityOf(r);
    const year = /(?:19|20)\d{2}/.exec(r.date)?.[0] ?? "";
    if (!years.has(year) || RANK[severity] > RANK[years.get(year)!]) years.set(year, severity);
    if (RANK[severity] > RANK[worst]) worst = severity;
  }
  return { byYear: [...years].map(([year, severity]) => ({ year, severity })).sort((a, b) => a.year.localeCompare(b.year)), worst };
}

/** Rinda SITUĀCIJAS KARTEI; tukša, ja bojājumu ierakstu nav. */
export function damageSeverityLine(f: DamageSeverityFacts): string {
  if (f.byYear.length === 0 && f.worst === "unknown") return "";
  const rows = f.byYear.slice(-5).map((y) => `${y.year || "bez datuma"} - ${DAMAGE_SEVERITY_LV[y.severity]}`);
  return `Bojājumu smagums (kods): ${rows.join("; ") || DAMAGE_SEVERITY_LV[f.worst]}`;
}

const DAMAGE_WORD_RE = /bojājum\p{L}*|negadījum\p{L}*/iu;
const MILD_RE = /(?<!\p{L})(?:kosmētisk\p{L}*|neliel\p{L}*|nebūtisk\p{L}*|sīk[isu]\p{L}*)(?!\p{L})/iu;
const HEAVY_RE = /(?<!\p{L})smag(?:s|i|u|a|as|iem|ie|os)?(?!\p{L})|nesoš\p{L}*\s+daļ\p{L}*|struktur\p{L}*\s+bojājum/iu;
const NOT_A_CLAIM_RE = /(?<!\p{L})(?:nav|netika|nerada|neliecin\p{L}*|nenorād\p{L}*|neuzrād\p{L}*|nerāda|neapstiprin\p{L}*|nekonstat\p{L}*|nefiks\p{L}*|bez|ja|vai|jāpārbauda|pārbaudīt|izslēgt|pārliecinā\p{L}*|var|varētu)(?!\p{L})/iu;

export type DamageSeverityMismatch = { sentence: string; actual: DamageSeverity };

/**
 * Teksts bojājumus sauc par kosmētiskiem / nelieliem, kaut kods redz vidējus vai smagus - vai otrādi.
 * Ja teikumā ir gads, salīdzina ar šo gadu; bez gada - tikai, ja VISI zināmie ieraksti runā pretī.
 */
export function findDamageSeverityMismatches(text: string, f: DamageSeverityFacts): DamageSeverityMismatch[] {
  const known = f.byYear.filter((y) => y.severity !== "unknown");
  if (known.length === 0) return [];
  const out: DamageSeverityMismatch[] = [];
  for (const sentence of lawSentencesOf(text)) {
    if (!DAMAGE_WORD_RE.test(sentence) || NOT_A_CLAIM_RE.test(sentence)) continue;
    const mild = MILD_RE.test(sentence);
    const heavy = HEAVY_RE.test(sentence);
    if (mild === heavy) continue;
    const years: string[] = sentence.match(/(?:19|20)\d{2}/g) ?? [];
    const scope = years.length ? known.filter((y) => years.includes(y.year)) : known;
    // Gads bez zināmas klases vai kāds nezināms ieraksts bez gada norādes - nespriež.
    if (scope.length === 0 || (!years.length && known.length !== f.byYear.length)) continue;
    const contradicts = scope.every((y) => (mild ? RANK[y.severity] >= RANK.medium : y.severity === "cosmetic"));
    if (contradicts) out.push({ sentence, actual: scope[scope.length - 1]!.severity });
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// Remonta summas pret apdrošināšanas summām
// -------------------------------------------------------------------------------------------

export type DamageAmountKind = "insurance" | "repair" | "loss";
export type DamageAmountFact = { kind: DamageAmountKind; lo: number; hi: number };

export function damageAmountFacts(sourceBlocks: WorkspaceSourceBlocks): DamageAmountFact[] {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const out: DamageAmountFact[] = [];
  const add = (kind: DamageAmountKind, raw: string | null | undefined) => {
    const b = amountBounds(raw);
    if (b && b.hi > 0) out.push({ kind, ...b });
  };
  for (const r of blocks.ltab.rows ?? []) add("insurance", r.lossAmount);
  for (const b of [blocks.autodna, blocks.carfax]) for (const r of b.incidents ?? []) add("loss", r.lossAmount);
  // CarVertical summa ir «aptuvenā remonta vērtība».
  for (const r of blocks.carvertical.incidents ?? []) add("repair", r.lossAmount);
  for (const r of [...(blocks.cc_vin.damages ?? []), ...(blocks.asv.damages ?? [])]) {
    if (isCcVinRepairEstimateText(r.description)) add("repair", r.amount);
  }
  return out;
}

const EUR_IN_TEXT_RE = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{3,6})(?:,\d{2})?\s?(?:€|EUR|eiro)/giu;
const REPAIR_AMOUNT_RE = /remont\p{L}*[^.!?\n]{0,40}?(?:izmaks|summ|tām|rēķin|vērtīb|maks)\p{L}*|(?:izmaks|summ|tām|rēķin)\p{L}*[^.!?\n]{0,20}?remont\p{L}*|remont\p{L}*\s+(?:par|ap|aptuveni)\s/iu;
const INSURANCE_AMOUNT_RE = /apdrošinā\p{L}*|atlīdzīb\p{L}*|OCTA|KASKO|LTAB/iu;

export type DamageAmountMismatch = { sentence: string; amount: number; reason: string };

export function findDamageAmountMixups(text: string, facts: readonly DamageAmountFact[]): DamageAmountMismatch[] {
  if (facts.length === 0) return [];
  const out: DamageAmountMismatch[] = [];
  const insurance = facts.filter((f) => f.kind === "insurance");
  const repair = facts.filter((f) => f.kind === "repair");
  const matches = (n: number, list: readonly DamageAmountFact[]) => list.some((f) => n === f.lo || n === f.hi);
  for (const sentence of lawSentencesOf(text)) {
    if (isHypotheticalNegationSentence(sentence)) continue;
    const saysRepair = REPAIR_AMOUNT_RE.test(sentence);
    const saysInsurance = INSURANCE_AMOUNT_RE.test(sentence);
    for (const m of sentence.matchAll(EUR_IN_TEXT_RE)) {
      const n = Number(m[1]!.replace(/\D/g, ""));
      const isInsurance = matches(n, insurance);
      const isRepair = matches(n, repair);
      if (saysRepair && !saysInsurance && isInsurance && !isRepair) {
        out.push({ sentence, amount: n, reason: "tā ir apdrošināšanas atlīdzība, ne remonta izmaksas" });
        break;
      }
      if (saysInsurance && !saysRepair && isRepair && !isInsurance && !matches(n, facts.filter((f) => f.kind === "loss"))) {
        out.push({ sentence, amount: n, reason: "tā ir remonta aplēse, ne apdrošināšanas atlīdzība" });
        break;
      }
      if (!isInsurance && !isRepair && insurance.some((a) => repair.some((b) => a.hi + b.hi === n || a.lo + b.lo === n))) {
        out.push({ sentence, amount: n, reason: "saskaitīta apdrošināšanas atlīdzība ar remonta aplēsi" });
        break;
      }
    }
  }
  return out;
}

/** Rinda SITUĀCIJAS KARTEI, ja summas veidu var sajaukt (abi veidi vai tikai remonta aplēse). */
export function damageAmountKindsLine(facts: readonly DamageAmountFact[]): string {
  const list = (kind: DamageAmountKind) =>
    [...new Set(facts.filter((f) => f.kind === kind).map((f) => (f.lo === f.hi ? `${f.hi}` : `${f.lo}-${f.hi}`)))].slice(0, 3).join(", ");
  const insurance = list("insurance");
  const repair = list("repair");
  // 23.12 (BMW 540i, Golf): arī viena pati remonta aplēse jāpasaka - AI to sauca par «zaudējumu atlīdzību».
  if (repair && !insurance) return `Summu veids: remonta izmaksu aplēse ${repair} € - NEsauc par atlīdzību (apdrošināšanas atlīdzību datos nav)`;
  if (!insurance || !repair) return "";
  return `Summu veidi (nejauc un nesummē): apdrošināšanas atlīdzība ${insurance} €; remonta aplēse ${repair} €`;
}
