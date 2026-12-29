/**
 * Nila 29.12.2026 vakara lēmumi kā formulas kodā (2. daļa). Tīrs fails (klients + serveris), bez AI.
 *
 * 1) RAŽOTĀJA ATSAUKUMI: atsaukumu analīzi neraksta nekur (riski, kopsavilkums, klātiene, avotu komentāri). Avota /
 *    dīlera komentārā paliek tikai konkrēts ieraksts par ŠO auto (datums vai kampaņas kods). Klātienes ieteikumos VIENS
 *    teikums `RECALL_DEALER_CHECK_SENTENCE_LV` - to ieliek kods.
 * 5) APGALVOJUMI: «apgalvojam tikai to, ko varam pierādīt ar faktiem» - kategoriska forma bez fakta teikumā ->
 *    brīdinājums adminam (tekstu NEpārraksta).
 * 8) PROVIN BUSINESS: klātienes sadaļas nav - klātienes teikumi pēc AI ārā; kopsavilkumu FlashMax neģenerē.
 */
import { dropSentences } from "@/lib/law-order-guards";
import { lawSentencesOf } from "@/lib/law-text-guards";

// -------------------------------------------------------------------------------------------
// 1. Ražotāja atsaukumi
// -------------------------------------------------------------------------------------------

/** Nila formulējums (29.12): vienīgais teikums par atsaukumiem klienta tekstā - klātienes ieteikumos. */
export const RECALL_DEALER_CHECK_SENTENCE_LV =
  "Rekomendējam pie oficiālā dīlera pēc VIN pārbaudīt, vai automašīnai nav neizpildītu atsaukumu kampaņu.";

/** Atsaukumu tēma (ne «atsauksme» - Google atsauksmes). */
export const RECALL_TOPIC_RE =
  /(?<!\p{L})(?:atsaukum\p{L}*|recall\p{L}*|rückruf\p{L}*|safety\s*gate|rapex|(?:servisa|ražotāja|atsaukšanas)\s+kampaņ\p{L}*|kampaņ\p{L}*\s+(?:kod\p{L}*|numur\p{L}*))|(?<![\p{L}\p{N}])(?:KBA|NHTSA|VOSA)(?![\p{L}\p{N}])/iu;
/** Konkrēts ieraksts: pilns datums vai kampaņas kods («A12/00062/21», «23V-456», «0AB7»). */
const CONCRETE_RECORD_RE = /\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}|(?<![\p{L}\p{N}])(?=[A-Z0-9/-]*\d)(?=[A-Z0-9/-]*[A-Z])[A-Z0-9]{2,}(?:[/-][A-Z0-9]{1,})+(?![\p{L}\p{N}])/u;
/** Modeļa / markas līmenis vai noliegums - nav fakts par šo auto. */
const NOT_THIS_CAR_RE =
  /modeļ\p{L}*|mark\p{L}*\s+līmen|šīs\s+paaudzes|(?<!\p{L})(?:nav|netika|nekonstat\p{L}*|nefiksēt\p{L}*|nav\s+atrast\p{L}*|nav\s+zinām\p{L}*|ieteicams|iesakām|rekomendējam|vērts|jāpārbauda|jānoskaidro|pārbaudīt)(?!\p{L})/iu;

function isCanonicalRecallSentence(s: string): boolean {
  return s.trim() === RECALL_DEALER_CHECK_SENTENCE_LV;
}

/** Teikums ir atsaukumu analīze (ne konkrēts ieraksts par šo auto). */
export function isRecallAnalysisSentence(s: string, mode: "synthesis" | "source"): boolean {
  if (!RECALL_TOPIC_RE.test(s) || isCanonicalRecallSentence(s)) return false;
  if (mode === "synthesis") return true;
  return !(CONCRETE_RECORD_RE.test(s) && !NOT_THIS_CAR_RE.test(s));
}

/**
 * Pēc AI: atsaukumu analīze ārā. `synthesis` (riski, kopsavilkums, klātiene) - visi atsaukumu teikumi un sadaļa
 * «Ražotāja atsaukumi»; `source` (avotu / dīlera komentāri) - paliek tikai konkrēti ieraksti par šo auto.
 * `keep` - operatora teksts, tā teikumus neaiztiek.
 */
export function stripRecallAnalysis(text: string, mode: "synthesis" | "source", keep = ""): string {
  if (!text?.trim() || !RECALL_TOPIC_RE.test(text)) return text;
  return dropSentences(text, (s) => isRecallAnalysisSentence(s, mode) && !(keep && keep.includes(s)));
}

/** Klātienes ieteikumi: atsaukumu analīze ārā, Nila teikums vienreiz (lauka beigās). Idempotents. */
export function ensureRecallDealerCheckSentence(text: string, keep = ""): string {
  const stripped = stripRecallAnalysis(text ?? "", "synthesis", keep);
  const parts = stripped.split(RECALL_DEALER_CHECK_SENTENCE_LV);
  const clean = parts
    .join("")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!clean) return RECALL_DEALER_CHECK_SENTENCE_LV;
  return `${clean}\n\n${RECALL_DEALER_CHECK_SENTENCE_LV}`;
}

/** Pirms PDF (tikai brīdinājums): atsaukumu analīze laukā, kur tai nav vietas. */
export function findRecallAnalysisSentences(text: string, mode: "synthesis" | "source"): string[] {
  return lawSentencesOf(text).filter((s) => isRecallAnalysisSentence(s, mode));
}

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
