/**
 * Atskaites «3. Kopsavilkums» noslēguma teikums (Nils 01.12, lēmums A).
 *
 * Pieci scenāriji no labākā līdz sliktākajam. Teikums apraksta TIKAI konstatēto:
 * bez «iesakām / neiesakām», bez pirkt/nepirkt verdikta un bez avotu skaita
 * (25.11: PROVIN dod ieteikumus, lēmumu pieņem klients).
 *
 * Scenāriju izvēlas deterministiski no kanoniskajiem faktiem (nevis AI),
 * AI to saņem uzvednē, un kods to pievieno teksta beigās.
 */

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

/** Fiksētie teksti (izņemot «serious», kam iemesls tiek ielikts pēc faktiem). */
export const REPORT_CLOSING_TEXT: Record<Exclude<ReportClosingScenario, "serious">, string> = {
  clear: "Kopsavilkums: Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
  clear_with_recommendations:
    "Kopsavilkums: Izvērtējot pieejamos datus un ievērojot minētās rekomendācijas, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
  check_in_person:
    "Kopsavilkums: Izvērtējot pieejamos datus, konstatēti punkti, kas pirms lēmuma par automašīnas iegādi jāpārbauda klātienē vai servisā.",
  data_inconsistency:
    "Kopsavilkums: Datos konstatētas būtiskas neatbilstības, kas jānoskaidro pirms lēmuma par automašīnas iegādi.",
};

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
 * 3 check_in_person - 2+ bojājumu notikumi vai ieraksti;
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
  const damage = Math.max(s.reportIncidentCount, s.damageEvidenceCount);
  if (damage >= 2) return "check_in_person";
  if (damage === 1 || s.suspectedEntryErrorCount > 0 || s.alertCount > 0 || s.dealerBodyWork) {
    return "clear_with_recommendations";
  }
  return "clear";
}

function seriousReason(s: ReportClosingSignals): { reason: string; plural: boolean } {
  const rollback = s.rollbackCount > 0;
  if (rollback && s.totalLoss) return { reason: "nobraukuma samazinājums un pilnīgs zaudējums", plural: true };
  if (s.totalLoss) return { reason: "pilnīgs zaudējums", plural: false };
  return { reason: "nobraukuma samazinājums", plural: false };
}

/** Gala teikums konkrētajam scenārijam. */
export function reportClosingSentence(scenario: ReportClosingScenario, s: ReportClosingSignals): string {
  if (scenario !== "serious") return REPORT_CLOSING_TEXT[scenario];
  const { reason, plural } = seriousReason(s);
  return `Kopsavilkums: Datos ${plural ? "fiksēti" : "fiksēts"} ${reason}, tāpēc pirms lēmuma par automašīnas iegādi visi apstākļi rūpīgi jāizvērtē.`;
}

export type ReportClosing = { scenario: ReportClosingScenario; sentence: string };

export function resolveReportClosing(s: ReportClosingSignals): ReportClosing {
  const scenario = selectReportClosingScenario(s);
  return { scenario, sentence: reportClosingSentence(scenario, s) };
}

/** Uzvednes bloks «3. Kopsavilkums» AI: kāds noslēgums būs, lai fakti un rekomendācija tam atbilst. */
export function reportClosingPromptBlock(closing: ReportClosing): string {
  const recommendationHint =
    closing.scenario === "clear"
      ? "Datos nav punktu, kas prasa pārbaudi - „Rekomendācija” daļu IZLAID."
      : closing.scenario === "clear_with_recommendations"
        ? "Noslēgums atsaucas uz „minētajām rekomendācijām”, tāpēc „Rekomendācija” daļa ir OBLIGĀTA (1-2 teikumi, ko pārbaudīt)."
        : "„Rekomendācija” daļa ir OBLIGĀTA: nosauc konkrētos punktus, kas jāpārbauda vai jānoskaidro.";
  return [
    "NOSLĒGUMA TEIKUMS (pievieno sistēma, obligāti):",
    `Teksta beigās sistēma pievienos šo teikumu burtiski: „${closing.sentence}”`,
    "- Pats NERAKSTI savu noslēgumu, vērtējumu vai rindu, kas sākas ar „Kopsavilkums:”.",
    "- Fakti un rekomendācija nedrīkst runāt pretī šim teikumam.",
    `- ${recommendationHint}`,
  ].join("\n");
}

const CLOSING_PARAGRAPH_RE = /^\s*Kopsavilkums\s*:/i;

/**
 * Noņem AI uzrakstītu «Kopsavilkums: …» rindkopu un pievieno izvēlēto noslēgumu.
 * Teksts - rindkopas, atdalītas ar tukšu rindu.
 */
export function applyReportClosingSentence(text: string, sentence: string): string {
  const paragraphs = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p && !CLOSING_PARAGRAPH_RE.test(p));
  if (!sentence.trim()) return paragraphs.join("\n\n");
  return [...paragraphs, sentence.trim()].join("\n\n");
}

const REGISTRY_RESTRICTION_RE =
  /ierobežojum|aizliegum|noņemts no reģistra|izņemt\p{L}* no uzskaites|decommission|restriction|prohibition/iu;

/** Faktu lapas apakškopa, ko lieto noslēguma izvēlē. */
export type ReportClosingFactsLike = {
  /** `crossCountryCautious` - neliels kritums starp dažādu valstu reģistriem (faktu lapa). */
  rollbacks: ReadonlyArray<{ crossCountryCautious?: boolean }>;
  odometerAnomaly: boolean;
  carverticalMileageWarning: boolean;
  listingBelowRecorded?: ReadonlyArray<unknown>;
  registryStatusLines: readonly string[];
  totalLoss?: boolean;
  reportIncidentCount: number;
  damageEvidence: { total: number; hasDealerBodyOrGlassWork: boolean };
  suspectedEntryErrors: ReadonlyArray<unknown>;
  alertBannerTexts: readonly string[];
};

export function reportClosingSignalsFromFacts(facts: ReportClosingFactsLike): ReportClosingSignals {
  const cautious = facts.rollbacks.filter((r) => r.crossCountryCautious === true).length;
  return {
    rollbackCount: facts.rollbacks.length - cautious,
    cautiousDropCount: cautious,
    odometerAnomaly: facts.odometerAnomaly,
    carverticalMileageWarning: facts.carverticalMileageWarning,
    listingBelowRecordedCount: facts.listingBelowRecorded?.length ?? 0,
    registryRestrictionCount: facts.registryStatusLines.filter((l) => REGISTRY_RESTRICTION_RE.test(l)).length,
    totalLoss: facts.totalLoss === true,
    reportIncidentCount: facts.reportIncidentCount,
    damageEvidenceCount: facts.damageEvidence.total,
    suspectedEntryErrorCount: facts.suspectedEntryErrors.length,
    alertCount: facts.alertBannerTexts.length,
    dealerBodyWork: facts.damageEvidence.hasDealerBodyOrGlassWork,
  };
}
