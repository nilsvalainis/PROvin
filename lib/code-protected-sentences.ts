/**
 * Koda ieliktie (kanoniskie) teikumi, ko FLASH MAX noslēguma pārbaude un critic NEDRĪKST ierosināt mainīt
 * (Nils 17.12.2026, Vivaro: Opus noņēma secinājumu kā «pirkuma verdiktu» un DE dokumentu soli kā «nepamatotu»).
 *
 * - secinājums no scenārija (report-closing-sentence.ts; Nila 07.12: «būtiski šķēršļi … netika konstatēti» paliek);
 * - nākamā soļa teikums no valstu tabulas (report-next-step-by-country.ts);
 * - tempu teikums (mileage-rate-segments.ts);
 * - sadales piedziņas teikums (unit-facts/timing-drive.ts);
 * - odometra anomālijas teksts (odometer-isolated-low.ts);
 * - tempa anomālijas teksts (mileage-rate-anomalies.ts, 18.12);
 * - atsaukumu un dīlera ieraksta kanoniskie teikumi.
 *
 * Tīrs fails (klients + serveris).
 */
import { REPORT_CLOSING_TEXT, REPORT_CLOSING_TEXT_B2B } from "@/lib/report-closing-sentence";
import { isSummaryAlertSentence } from "@/lib/summary-alerts";
import { ALL_NEXT_STEP_ENTRIES } from "@/lib/report-next-step-by-country";

const EXACT: readonly string[] = [
  ...Object.values(REPORT_CLOSING_TEXT),
  ...Object.values(REPORT_CLOSING_TEXT_B2B),
  ...ALL_NEXT_STEP_ENTRIES.map((e) => e.sentenceLv),
];

const PATTERNS: readonly RegExp[] = [
  /^Datos ir (?:divi |trīs |četri |pieci |\d+ )?punkt\p{L}*, kas jāpārbauda: /u,
  /^Datos fiksēt[sia] (?:nobraukuma (?:samazinājums|anomālija)|pilnīgs zaudējums)/u,
  /^Vidējais temps[: ]/u,
  /^Līdz \d{4}\. gadam ap [\d ]+ km gadā/u,
  /^[A-Z0-9]{3,10} dzinējam ir (?:sadales ķēde|\p{L}+ zobsiksnas|zobsiksna|zobratu)/u,
  /^\d{1,2}\.\d{1,2}\.\d{4} rādījums \([\d ]+ km\) ir par [\d ]+ km zemāks nekā/u,
  /^Ar augstu ticamību tā ir odometra korekcija pirms/u,
  /^Tas ir nobraukuma samazinājums(?: pēc ievešanas \p{L}+)? - /u,
  /^Mazāk ticamas alternatīvas, ko nevar pilnībā izslēgt/u,
  /^Tā var būt odometra korekcija pirms/u,
  /^Vienlaikus ir citas ticamas alternatīvas, ko nevar pilnībā izslēgt/u,
  /^Ieteicams pieprasīt servisa dokumentus par periodu/u,
  /^Ieteicams pieprasīt servisa un apskašu dokumentus par periodu/u,
  // 25.12 (Nila vienkāršotais teksts); vecās formas paliek agrāk ģenerētajiem laukiem.
  /^\S+ fiksēti [\d ]+ km, bet \S+ tikai [\d ]+ km - par [\d ]+ km mazāk\.$/u,
  /^Tā ir odometra manipulācija: turpmākie rādījumi pieaug no zemākā līmeņa/u,
  /^Iespējama odometra korekcija(?: vai datu neatbilstība starp valstu reģistriem)?(?:,|: turpmākie) /u,
  /^Faktiskais nobraukums ir lielāks par (?:sludinājumā norādīto|rādīto)\.$/u,
  /^Lai rādījums būtu īsts, no \d{2}\.\d{4} līdz /u,
  /^Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos\.$/u,
  /^No \d{2}\.\d{4} līdz \d{2}\.\d{4} nobraukums pieaudzis (?:tikai )?par [\d ]+ km/u,
  /^Iespējamie skaidrojumi: /u,
  // 23.12 (BMW 530d): faktiskais nobraukums, ievades kļūda ar aprēķinu, daļiņu filtrs.
  /^Faktiskais nobraukums ir (?:aptuveni|vismaz ap) [\d ]+ km, nevis /u,
  /^\d{2}\.\d{2}\.\d{4} ierakstā ir [\d ]+ km, bet \d{2}\.\d{2}\.\d{4} bija [\d ]+ km un /u,
  /^Lai šis rādījums būtu īsts, līdz nākamajam ierakstam /u,
  /; visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti, un nobraukuma vērtējumu tas nemaina\.$/u,
  /^Ja, ievadot rādījumu, (?:izlaists viens cipars|viens cipars ierakstīts nepareizā vietā) /u,
  /^\d{2}\.\d{2}\.\d{4} apskatē izplūdes cieto daļiņu koncentrācija /u,
  // 29.12 (Nils): DPF pie ārvalsts apskates - trīs koda teikumi.
  /^Šim dīzeļauto ar sodrēju filtru \(DPF\) Latvijā atgāzu cieto daļiņu mērījums apskatē vēl nav veikts/u,
  /^Pirms iegādes jāveic sodrēju filtra \(DPF\) diagnostika ar atgāzu pārbaudi/u,
  /^Labā stāvoklī esoša filtra mērījums parasti nepārsniedz 100 000 cieto daļiņu/u,
  /^Šim modelim zināma ražotāja kampaņa, bet tās attiecināmība/u,
  /^Pēc dīlera datiem \d{1,2}\.\d{1,2}\.\d{4}(?: ar nobraukumu [\d ]+ km)? pie šī mezgla jau veikts darbs\.$/u,
];

function norm(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function sentencesOf(text: string): string[] {
  return (text ?? "")
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(\d])/u))
    .map(norm)
    .filter(Boolean);
}

export function isCodeProtectedSentence(sentence: string): boolean {
  const s = norm(sentence);
  if (!s) return false;
  if (EXACT.some((e) => norm(e) === s)) return true;
  return PATTERNS.some((re) => re.test(s)) || isSummaryAlertSentence(s);
}

/** Aizsargātie teikumi tekstā (tādā formā, kā tekstā). */
export function codeProtectedSentencesIn(text: string): string[] {
  return [...new Set(sentencesOf(text).filter(isCodeProtectedSentence))];
}

/** Vai labojuma fragments skar aizsargātu teikumu (satur to, ir tā daļa vai pārklājas ar tā sākumu). */
export function findingTouchesProtected(find: string, fieldText: string): boolean {
  const f = norm(find);
  if (!f) return false;
  return codeProtectedSentencesIn(fieldText).some((p) => p.includes(f) || f.includes(p) || f.includes(p.slice(0, 40)));
}
