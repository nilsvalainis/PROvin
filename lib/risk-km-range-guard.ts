/**
 * Nils 17.12.2026 (pēc reālā testa): risku / apskates tekstā kaišu skaidrojumos NAV konkrētu tipiskā nobraukuma
 * diapazonu («parasti diapazonā no 200 000 līdz 300 000 km», «40 000-80 000 km intervālā», «ar nobraukumu virs
 * 200 000 km», «ap 120 tūkst. km»). Vietā - «šajā nobraukuma posmā». Auto faktiskais nobraukums un dīlera ierakstu
 * km (tie ir avotu datos) paliek.
 *
 * - `findRiskKmRangePhrases` - atrod (critic: ieteikums operatoram «bija / būs»);
 * - `rewriteRiskKmRanges` - pārraksta vienkāršos (apstākļa) gadījumus; predikāta formas («intervāls ir no … līdz …»)
 *   paliek critic ieteikumam.
 *
 * Tīrs fails.
 */

export const KM_RANGE_REPLACEMENT = "šajā nobraukuma posmā";

const N = String.raw`(?:\d{1,3}(?:[   ]\d{3})+|\d{4,})`;
const TK = String.raw`(?:\d{1,3}(?:[.,]\d)?\s*tūkst\.?)`;
const NUM = String.raw`(?:${N}|${TK})`;
const KM = String.raw`\s*km\b`;

/** Diapazons ar km: «no N līdz M km», «N-M km», «N līdz M km» (+ «diapazonā / intervālā / robežās»). */
const RANGE_RE = new RegExp(
  String.raw`(?:(?:parasti|bieži|tipiski|aptuveni)\s+)?(?:(?:ar\s+nobraukumu|nobraukum\p{L}*|diapazonā|intervālā|robežās|posmā)\s+)?(?:no\s+)?${NUM}\s*(?:-|–|—|līdz)\s*${NUM}${KM}(?:\s+(?:diapazonā|intervālā|robežās|nobraukumā|posmā))?`,
  "giu",
);
/** Slieksnis: «ar nobraukumu virs N km», «nobraukumam pārsniedzot N km», «pie / ap / pēc N km», «ap 120 tūkst. km». */
const THRESHOLD_RE = new RegExp(
  String.raw`(?:(?:ar\s+nobraukumu|nobraukumam)\s+)?(?:virs|pēc|pie|ap|aptuveni|līdz|pārsniedzot)\s+(${NUM})${KM}`,
  "giu",
);
/** Predikāta konteksts - mehāniska aizstāšana dotu nepareizu teikumu («intervāls ir šajā nobraukuma posmā»). */
const PREDICATE_BEFORE_RE = /(?:\bir|\bbūs|\bbija|\bsasniedz\p{L}*|\bpārsniedz\p{L}*|\bsākas|\bbeidzas|\bsasniegts|\bkļūst|\bsāk)\s*$/iu;

function kmValue(raw: string): number {
  const t = raw.replace(/[\s  ]/g, "");
  const tk = t.match(/^(\d+(?:[.,]\d)?)tūkst/iu);
  if (tk) return Math.round(Number(tk[1]!.replace(",", ".")) * 1000);
  return Number(t.replace(/\D/g, ""));
}

/** Skaitļi, kas ir avotu datos (faktiskais nobraukums, dīlera ieraksti) - tos neaiztiek. */
export function kmValuesInText(text: string): Set<number> {
  const out = new Set<number>();
  for (const m of (text ?? "").matchAll(new RegExp(N, "gu"))) out.add(kmValue(m[0]));
  return out;
}

export type RiskKmRangeHit = {
  sentence: string;
  phrase: string;
  /** Vai drīkst pārrakstīt mehāniski (apstākļa forma). */
  rewritable: boolean;
};

function sentencesOf(text: string): string[] {
  return (text ?? "")
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(])/u))
    .map((s) => s.trim())
    .filter(Boolean);
}

function hitsInSentence(s: string, allowed: ReadonlySet<number>): RiskKmRangeHit[] {
  const hits: RiskKmRangeHit[] = [];
  const covered: Array<[number, number]> = [];
  for (const m of s.matchAll(RANGE_RE)) {
    const before = s.slice(0, m.index);
    hits.push({ sentence: s, phrase: m[0], rewritable: !PREDICATE_BEFORE_RE.test(before) });
    covered.push([m.index!, m.index! + m[0].length]);
  }
  for (const m of s.matchAll(THRESHOLD_RE)) {
    const start = m.index!;
    if (covered.some(([a, b]) => start >= a && start < b)) continue;
    const v = kmValue(m[1]!);
    // Faktiskais nobraukums / dīlera ieraksts (avotu datos) vai neapaļš skaitlis - fakts, ne tipiskā josla.
    if (allowed.has(v) || v % 5000 !== 0) continue;
    const before = s.slice(0, start);
    // 25.12 (BMW 530d): «faktisko nobraukumu virs 340 000 km» ir šī auto nobraukums, ne kaites josla.
    if (/faktisk\p{L}*\s+nobraukum\p{L}*\s*$/iu.test(before)) continue;
    hits.push({ sentence: s, phrase: m[0], rewritable: !PREDICATE_BEFORE_RE.test(before) });
  }
  return hits;
}

/** Visi km diapazoni / sliekšņi kaišu skaidrojumos. `sourceText` - avotu dati (no tiem skaitļi paliek). */
export function findRiskKmRangePhrases(text: string, sourceText = ""): RiskKmRangeHit[] {
  const allowed = kmValuesInText(sourceText);
  return sentencesOf(text).flatMap((s) => hitsInSentence(s, allowed));
}

function replacePhrase(sentence: string, phrase: string): string {
  const idx = sentence.indexOf(phrase);
  if (idx < 0) return sentence;
  const atStart = sentence.slice(0, idx).trim() === "";
  const repl = atStart ? "Šajā nobraukuma posmā" : KM_RANGE_REPLACEMENT;
  return (sentence.slice(0, idx) + repl + sentence.slice(idx + phrase.length))
    .replace(/(šajā nobraukuma posmā)(?:,?\s+šajā nobraukuma posmā)+/giu, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1");
}

/** Critic ieteikums: viss teikums ar aizstātām frāzēm (arī predikāta formās - operators izlemj). */
export function suggestKmRangeSentence(hit: RiskKmRangeHit, allHitsInSentence: readonly RiskKmRangeHit[]): string {
  return allHitsInSentence.reduce((s, h) => replacePhrase(s, h.phrase), hit.sentence);
}

/**
 * 17.12 (2. kārta, Vivaro): viena frāze visur - «šajā nobraukumā iespējams / iespējama» -> «šajā nobraukuma posmā
 * var parādīties»; «šajā nobraukumā» -> «šajā nobraukuma posmā».
 */
export function normalizeMileageStagePhrase(text: string): string {
  if (!text) return text;
  return text
    // 17.12 (5. kārta): vecais virsraksts «Nākamajos 100 000 km» ir km diapazons - «Šajā nobraukuma posmā».
    .replace(/([Nn])ākamajos\s+(?:~\s*)?100[\s\u00a0]*000\s*km/gu, (_m, n: string) => (n === "N" ? "Šajā nobraukuma posmā" : "šajā nobraukuma posmā"))
    .replace(/([Šš])ajā\s+nobraukumā\s+(?:ir\s+)?iespējam\p{L}*/gu, "$1ajā nobraukuma posmā var parādīties")
    .replace(/([Šš])ajā\s+nobraukumā/gu, "$1ajā nobraukuma posmā")
    .replace(/([Šš])ādā\s+nobraukumā/gu, "$1ajā nobraukuma posmā");
}

/** Deterministiski pārraksta vienkāršos gadījumus; pārējo atstāj (critic). Idempotents. */
export function rewriteRiskKmRanges(text: string, sourceText = ""): string {
  if (!text) return text;
  const allowed = kmValuesInText(sourceText);
  let out = normalizeMileageStagePhrase(text);
  for (const s of sentencesOf(out)) {
    const hits = hitsInSentence(s, allowed).filter((h) => h.rewritable);
    if (hits.length === 0) continue;
    out = out.replace(s, hits.reduce((acc, h) => replacePhrase(acc, h.phrase), s));
  }
  return out;
}
