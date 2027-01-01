/**
 * Nila 29.12.2026 vakara lēmumi kā formulas kodā (2. daļa). Tīrs fails (klients + serveris), bez AI.
 *
 * 1) RAŽOTĀJA ATSAUKUMI: no 01.01.2027 - `lib/recall-text-law.ts` (nekur, izņemot dīlera datus par šo auto).
 * 5) APGALVOJUMI: «apgalvojam tikai to, ko varam pierādīt ar faktiem» - kategoriska forma bez fakta teikumā ->
 *    brīdinājums adminam (tekstu NEpārraksta).
 * 8) PROVIN BUSINESS: klātienes sadaļas nav - klātienes teikumi pēc AI ārā; kopsavilkumu FlashMax neģenerē.
 */
import { dropSentences } from "@/lib/law-order-guards";
import { lawSentencesOf } from "@/lib/law-text-guards";

// -------------------------------------------------------------------------------------------
// 5. Apgalvojumi tikai ar faktiem
// -------------------------------------------------------------------------------------------

/** Kategoriska forma: «ir nolietots / nodilis / bojāts / izstiepusies», «ir sagaidāms», «noteikti būs». */
const CATEGORICAL_CLAIM_RE =
  /(?<!\p{L})(?:ir|būs)\s+(?:jau\s+)?(?:nolietot\p{L}*|nolietojies|nolietojusies|nodilis|nodilusi|nodiluši|nodilušas|bojāt(?:s|a|i|as)|izstiepies|izstiepusies|sagaidām(?:s|a|i|as)|neizbēgam\p{L}*|nepieciešam(?:s|a)\s+(?:nomaiņa|maiņa|remonts))(?!\p{L})|(?<!\p{L})noteikti\s+(?:būs|ir|vajadzēs|jā\p{L}+)(?!\p{L})/iu;
/** Fakts teikumā: datums / gads, ieraksts, mērījums, redzams foto, kļūdas kods, protokols. */
const CLAIM_EVIDENCE_RE =
  /\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}|(?<!\d)(?:19|20)\d{2}\.\s*gad|fiksēt\p{L}*|reģistrēt\p{L}*|ierakst\p{L}*|pēc\s+(?:dīlera|servisa|CSDD|avota|apskates|mērījuma)|mērījum\p{L}*|redzam\p{L}*|kļūd\p{L}*\s+kod|protokol\p{L}*|apstiprin\p{L}*|konstatēt\p{L}*/iu;
const HEDGED_RE = /(?<!\p{L})(?:var\s+(?:būt|būs)|iespējams|iespējama|varētu|nav\s+izslēgts|visticamāk)(?!\p{L})/iu;

/**
 * Teikumi ar kategorisku apgalvojumu bez fakta teikumā (Nils 29.12 «B»). Tikai brīdinājums - modeļa / operatora
 * tekstu kods nepārraksta: pārformulē uz «var būt sagaidāms», «iespējams» vai pieliek faktu.
 */
export function findUnprovenCategoricalClaims(text: string): string[] {
  return lawSentencesOf(text).filter((s) => CATEGORICAL_CLAIM_RE.test(s) && !CLAIM_EVIDENCE_RE.test(s) && !HEDGED_RE.test(s));
}

// -------------------------------------------------------------------------------------------
// 8. PROVIN Business - bez klātienes
// -------------------------------------------------------------------------------------------

/** Klātienes / servisa pārbaudes ieteikums (ne fakts par jau notikušu tehnisko apskati). */
const IN_PERSON_ADVICE_RE =
  /klātien\p{L}*|testa\s+braucien\p{L}*|(?<!\p{L})(?:jā|ieteicams\s+|iesakām\s+|rekomendējam\s+|vērts\s+|ir\s+vērts\s+)(?:pārbaud|novērt|apskat|pārliecin|pieprasīt|pajautāt|noskaidrot)\p{L}*|(?<!\p{L})servisā\s+(?:jā|ieteicams|vērts)\p{L}*/iu;

/** Business atskaitē klātienes sadaļas nav (Nils 29.12, 2.3): teikumi ar klātienes ieteikumu ārā. */
export function stripInPersonAdvice(text: string, keep = ""): string {
  if (!text?.trim() || !IN_PERSON_ADVICE_RE.test(text)) return text;
  return dropSentences(text, (s) => IN_PERSON_ADVICE_RE.test(s) && !(keep && keep.includes(s)));
}

export function findInPersonAdvice(text: string): string[] {
  return lawSentencesOf(text).filter((s) => IN_PERSON_ADVICE_RE.test(s));
}

/** FlashMax lauki, ko Business atskaitē neģenerē (kopsavilkumu Nils dzēš; klātienes sadaļas nav). */
export const BUSINESS_SKIPPED_FLASHMAX_FIELDS: ReadonlySet<string> = new Set(["summary", "inspection"]);
