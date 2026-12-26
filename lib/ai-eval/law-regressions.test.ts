/**
 * Nila satura likumu regresijas testi (17.12.2026, 1. daļa no 3).
 * Likumu avots - viena vieta: lib/provin-style-canon.ts. Jaunu likumu pievieno kanonā + šeit.
 *
 * Katram likumam: (a) prompts satur noteikumu tajā laukā, kur tam jābūt;
 * (b) ja ir deterministisks sargs - reāla tipa kļūdains teksts tiek izlabots / izmests.
 * Likumi bez sarga - faila beigās TODO saraksts (3. daļas «critic» ievade).
 * Nekādu maksas AI izsaukumu.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { runDeterministicCritic } from "@/lib/ai-critic";
import bmwFixture from "@/lib/ai-eval/fixtures/bmw-540d-g31-regression.json";
import golden from "@/lib/ai-eval/fixtures/golden-comments.json";
import { findSellerHistoryAsks } from "@/lib/intermediary-import-guard";
import { buildLawOrderContext } from "@/lib/law-order-context";
import {
  findOemOilIntervalClaims,
  findOilExceededClaims,
  findUncheckedNegativeClaims,
  oilOemUnknownFromFacts,
  stripOemOilIntervalClaims,
} from "@/lib/law-order-guards";
import { formatOdometerCorrectionClientTextLv } from "@/lib/odometer-correction-estimate";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { describe, expect, it } from "vitest";
import {
  AI_INCIDENTS_SUMMARY_SYSTEM,
  AI_INSPECTION_RECOMMENDATIONS_SYSTEM,
  AI_LISTING_PEEK_COMMENT_SYSTEM,
  AI_MILEAGE_COMMENT_SYSTEM,
  AI_PRICE_ANALYSIS_SYSTEM,
  AI_SELLER_ANALYSIS_SYSTEM,
  AI_SUMMARY_ANALYSIS_SYSTEM,
  AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM,
  aiAutoRecordsOilIntervalSystemPrompt,
  aiSourceCommentSystemPrompt,
} from "@/lib/admin-ai-prompts";
import { AI_TECH_RISK_V2_TEXT_SYSTEM } from "@/lib/admin-ai-tech-risk-v2-prompts";
import { SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import {
  AI_ACTIONABLE_NEXT_STEP_RULES,
  AI_DAMAGE_WEIGHED_SENTENCE_RULES,
  AI_GAP_FILL_REASONING_RULES,
  AI_NO_SOURCE_NAMES_IN_SYNTHESIS_RULES,
  AI_NUMBER_ONCE_RULES,
  AI_SUMMARY_SHAPE_RULES,
  AI_TIMING_DRIVE_RULES,
  AI_CODE_KNOWN_ISSUES_FIRST_RULES,
  AI_RISK_NO_KM_RANGE_RULES,
  AI_DEREGISTERED_NOT_EXPORT_RULES,
  AI_INTERMEDIARY_IMPORT_RULES,
  AI_NEW_CAR_WARRANTY_RULES,
  AI_NO_PURCHASE_VERDICT_RULES,
  AI_ODOMETER_DROP_RULES,
  AI_OIL_INTERVAL_DISCLAIMER_RULES,
  AI_RISK_SECTION_ONLY_RISK_RULES,
  AI_SITUATION_AWARENESS_RULES,
  AI_STYLE_CANON_SHARED,
} from "@/lib/provin-style-canon";
import { PROVIN_AI_PROMPT_VERSION } from "@/lib/ai-prompt-version";
import { applyExpertFieldGuards } from "@/lib/ai-expert-field-guards";
import { INTERMEDIARY_REPLACEMENT_SENTENCE } from "@/lib/intermediary-import-guard";
import { stripRiskSectionAbsenceAndInspection } from "@/lib/dealer-wording-guard";
import { ensureOilIntervalNotes, oilNotSkippedNotePresent } from "@/lib/oil-interval-dealer-notes";
import {
  defaultOemOilIntervalForVehicle,
  oemOilIntervalUncertainForVehicle,
} from "@/lib/oem-oil-interval";
import {
  ODOMETER_CORRECTION_MAX_GAP_MONTHS,
  ODOMETER_CORRECTION_MIN_GAP_MONTHS,
  odometerCorrectionGapCapped,
} from "@/lib/odometer-correction-estimate";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import { REPORT_CLOSING_TEXT, applyReportOpeningSentence } from "@/lib/report-closing-sentence";
import { buildMileageRateSegments, formatMileageRateBlock, formatRateSummarySentenceLv } from "@/lib/mileage-rate-segments";
import { checkSummaryShape } from "@/lib/summary-shape";
import { summaryShapePromptBlocks } from "@/lib/summary-prompt-blocks";
import { checkTimingDriveText, lookupTimingDrive, timingDrivePromptBlock } from "@/lib/unit-facts/timing-drive";
import { CSDD_REMOVED_NOT_EXPORT_FACT_LV } from "@/lib/csdd-registry-signals";
import { dealerKbOldestYear, type DealerKbMake } from "@/lib/dealer-coverage-kb";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { SITUATION_MAP_HEADER, SITUATION_MAP_MAX_CHARS, buildSituationMap } from "@/lib/ai-situation-map";
import { buildAiCommentGenerationContext, buildAiOrderContextText, type AiOrderContextInput } from "@/lib/admin-ai-order-context";
import { CANONICAL_FACTS_HEADER, buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import {
  detectMileageRateAnomalies,
  enforceMileageRateAnomalyText,
  mileageRateAnomalySentenceLv,
} from "@/lib/mileage-rate-anomalies";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import { suggestFactCheckFix } from "@/lib/fact-check-suggested-fix";
import { postprocessSummaryText } from "@/lib/summary-postprocess";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";

/** Visi klienta lauku prompti, kas iekļauj kopīgo kanonu (field-agent + expert core). */
const SHARED_CANON_PROMPTS: Record<string, string> = {
  source_csdd: aiSourceCommentSystemPrompt(SOURCE_BLOCK_LABELS.csdd),
  source_dealer: aiSourceCommentSystemPrompt(SOURCE_BLOCK_LABELS.auto_records),
  technical_risks_v1: AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM,
  inspection: AI_INSPECTION_RECOMMENDATIONS_SYSTEM,
  summary: AI_SUMMARY_ANALYSIS_SYSTEM,
  mileage: AI_MILEAGE_COMMENT_SYSTEM,
  incidents: AI_INCIDENTS_SUMMARY_SYSTEM,
  price: AI_PRICE_ANALYSIS_SYSTEM,
  seller: AI_SELLER_ANALYSIS_SYSTEM,
  oil_intervals: aiAutoRecordsOilIntervalSystemPrompt(),
  listing_peek: AI_LISTING_PEEK_COMMENT_SYSTEM,
};

/** Kopīgā kanona likumi: [nosaukums, konstante, marķieris, kas jāredz katrā lauka promptā]. */
const SHARED_LAWS: Array<[string, string, string]> = [
  ["situācijas apziņa (17.12)", AI_SITUATION_AWARENESS_RULES, "SITUĀCIJAS APZIŅA (mandatory"],
  ["starpnieku ķēde - nejautāt pārdevējam par vēsturi (17.12)", AI_INTERMEDIARY_IMPORT_RULES, "STARPNIEKU ĶĒDE (mandatory)"],
  ["bez verdikta, bez avotu skaita, noslēguma teikums paliek (25.11, 07.12)", AI_NO_PURCHASE_VERDICT_RULES, "LĒMUMU PIEŅEM KLIENTS:"],
  ["noņemts no uzskaites nav izvests (09.12)", AI_DEREGISTERED_NOT_EXPORT_RULES, "NOŅEMTS NO UZSKAITES nav IZVESTS"],
  ["eļļas piebilde + OEM tikai, ja droši (26.11, 06.12)", AI_OIL_INTERVAL_DISCLAIMER_RULES, "EĻĻAS INTERVĀLS:"],
  ["jauns auto garantijā (08.12)", AI_NEW_CAR_WARRANTY_RULES, "JAUNS AUTO"],
  ["odometra korekcijas km tikai no faktiem (03.12)", AI_ODOMETER_DROP_RULES, "Korekcijas km (pierādītā un provizoriskā)"],
];

/** BMW regresijas fikstūras labie teksti (bez gaidāmajiem karogiem). */
function bmwFixtureTexts(): string[] {
  const cases = Object.values(bmwFixture).flatMap((v): { id?: string; text?: string }[] => (Array.isArray(v) ? v : []));
  return cases.filter((c) => c.id?.includes("good")).map((c) => c.text ?? "");
}

function count(hay: string, needle: string): number {
  return hay.split(needle).length - 1;
}

describe("likumu bibliotēka: kopīgais kanons", () => {
  it("prompta versija atjaunota", () => {
    expect(PROVIN_AI_PROMPT_VERSION).toBe("2026-12-27.3");
  });

  it.each(SHARED_LAWS)("%s - kanonā", (_name, rule, marker) => {
    expect(rule).toContain(marker);
    expect(AI_STYLE_CANON_SHARED).toContain(rule);
    expect(count(AI_STYLE_CANON_SHARED, marker)).toBe(1);
  });

  it.each(Object.entries(SHARED_CANON_PROMPTS))("%s prompts satur visus kopīgos likumus tieši vienreiz", (_field, prompt) => {
    for (const [name, , marker] of SHARED_LAWS) {
      expect(count(prompt, marker), `${name}`).toBe(1);
    }
  });
});

describe("situācijas apziņa (17.12)", () => {
  it("prasa pārbaudīt pārdevēju, vecumu / garantiju, valstis un datu robus", () => {
    for (const word of ["pārdevējs", "garantija", "valstis", "datu trūkst", "Neiesaki darbību"]) {
      expect(AI_SITUATION_AWARENESS_RULES).toContain(word);
    }
  });
});

describe("starpnieku ķēde (17.12) - sargs", () => {
  const VIVARO = `Opel Vivaro. Pirmā reģistrācija Slovēnijā 2011. gadā. Servisa ieraksti Vācijā 2014-2018.
CSDD: transportlīdzeklis Latvijā nav reģistrēts. Sludinājumu ievietojis autoplacis (pārdevējs: tirgotājs).`;
  const bad = "Ieteicams pajautāt pārdevējam par 2014. gada priekšējās daļas remontu un tā apjomu. Jāpārbauda šuves un spraugas.";

  it("«pajautājiet pārdevējam par 2014. gada remontu» -> fiziska pārbaude + dokumenti", () => {
    const out = applyExpertFieldGuards(bad, { sourceText: VIVARO });
    expect(out).not.toMatch(/pajautāt pārdevējam/);
    expect(out).toContain(INTERMEDIARY_REPLACEMENT_SENTENCE);
    expect(out).toContain("Jāpārbauda šuves un spraugas.");
  });

  it("privātpersona - ilggadējs īpašnieks: jautāt drīkst", () => {
    expect(applyExpertFieldGuards(bad, { sourceText: "Reģistrēts Latvijā kopš 2011. gada. Pārdevējs: privātpersona." })).toBe(bad);
  });
});

describe("SITUĀCIJAS KARTE (17.12, 2. daļa) - nonāk promptā un baro starpnieku sargu", () => {
  /** Opel Vivaro: SI 2011 -> DE servisi 2014-2018 -> LV neregistrēts, autoplacis (bez personas datiem). */
  function vivaroInput(): AiOrderContextInput {
    const b = createDefaultSourceBlocks();
    b.csdd = { ...b.csdd, makeModel: "OPEL VIVARO", modelYear: "2011", comments: "Nav piemērojams - auto nav reģistrēts LV." };
    b.carvertical = { ...b.carvertical, serviceHistory: [{ date: "14.06.2011", odometer: "20", country: "Slovēnija" }] };
    b.auto_records = {
      ...b.auto_records,
      serviceHistory: [
        { date: "12.03.2014", odometer: "98 000", country: "Vācija" },
        { date: "05.09.2018", odometer: "204 000", country: "Vācija" },
      ],
    };
    b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "Pārdod autoplacis, tikko ievests no Vācijas." };
    return { sessionId: "test-vivaro", vin: null, listingUrl: null, customerName: null, notes: null, sourceBlocks: b };
  }
  const bad = "Ieteicams pajautāt pārdevējam par 2014. gada priekšējās daļas remontu un tā apjomu. Jāpārbauda šuves un spraugas.";

  it("✨ lauku kontekstā karte ir PIRMS kanoniskās faktu lapas", async () => {
    const ctx = await buildAiCommentGenerationContext(vivaroInput(), "source");
    const at = ctx.indexOf(`=== ${SITUATION_MAP_HEADER}`);
    expect(at).toBe(0);
    expect(at).toBeLessThan(ctx.indexOf(`=== ${CANONICAL_FACTS_HEADER} ===`));
    expect(ctx).toMatch(/starpnieku ķēde: JĀ/);
  });

  it("pilnajā kontekstā (Copilot / faktu pārbaude) karte ir augšā", () => {
    expect(buildAiOrderContextText(vivaroInput()).startsWith(`=== ${SITUATION_MAP_HEADER}`)).toBe(true);
  });

  it("sargs ņem starpnieku pazīmi no kartes - arī bez atslēgvārdiem prompta tekstā", () => {
    const map = buildSituationMap(vivaroInput());
    expect(map.intermediaryImport).toBe(true);
    const out = applyExpertFieldGuards(bad, { sourceText: "", intermediaryImport: map.intermediaryImport });
    expect(out).not.toMatch(/pajautāt pārdevējam/);
    expect(out).toContain(INTERMEDIARY_REPLACEMENT_SENTENCE);
  });

  it("karte saka «nav starpnieku» - regex no teksta to nepārraksta", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = {
      ...b.csdd,
      registrationNumber: "AB1234",
      firstRegistration: "2015-04-10",
      registrationStatus: "Reģistrēts",
    };
    b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "Pārdod privātpersona, pirmais īpašnieks." };
    const map = buildSituationMap({ vin: null, sourceBlocks: b });
    expect(map.intermediaryImport).toBe(false);
    const misleading = "Pārdod autoplacis. Latvijā nav reģistrēts.";
    expect(applyExpertFieldGuards(bad, { sourceText: misleading, intermediaryImport: map.intermediaryImport })).toBe(bad);
  });
});

describe("bez verdikta (25.11) + secinājuma teikums paliek - tagad PIRMAIS (07.12 -> 17.12)", () => {
  it("lauku prompti nedublē principu - tas ir tikai kanonā", () => {
    expect(count(AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, "PROVIN dod ieteikumus")).toBe(0);
    expect(count(AI_SUMMARY_ANALYSIS_SYSTEM, "PROVIN pārbauda datus un dod ieteikumus")).toBe(1);
    expect(AI_NO_PURCHASE_VERDICT_RULES).toContain("kopsavilkuma PIRMAIS teikums");
    expect(AI_SUMMARY_ANALYSIS_SYSTEM).not.toContain("Noslēgumu „Kopsavilkums: …” pievieno sistēma");
  });

  it("17.12: secinājums sākumā, beigu «Kopsavilkums: …» kods vairs nepievieno un modeļa uzrakstīto izņem", () => {
    const opening = REPORT_CLOSING_TEXT.clear;
    const out = applyReportOpeningSentence(
      `Auto bijis Beļģijā.\n\nKopsavilkums: ${REPORT_CLOSING_TEXT.check_in_person}`,
      opening,
    );
    expect(out.split("\n\n")[0]).toBe(opening);
    expect(out).not.toMatch(/Kopsavilkums\s*:/);
    expect(out).not.toContain("jāpārbauda klātienē");
  });

  it("verdikta vārdi tiek atrasti (sargs)", () => {
    expect(findPurchaseVerdictHits("Slēdziens: šo auto neiesakām iegādāties.").length).toBeGreaterThan(0);
    expect(findPurchaseVerdictHits("Pirkt / nepirkt - lēmums ir jūsu.").length).toBeGreaterThan(0);
  });

  it("AUDITS secinājuma teikums «būtiski šķēršļi … netika konstatēti» nav verdikts - sargs to neaiztiek", () => {
    for (const sentence of [REPORT_CLOSING_TEXT.clear, REPORT_CLOSING_TEXT.clear_with_recommendations]) {
      expect(sentence).toContain("būtiski šķēršļi automašīnas iegādei netika konstatēti");
      expect(findPurchaseVerdictHits(sentence)).toEqual([]);
    }
  });
});

describe("kopsavilkums pēc Golf etalona (17.12)", () => {
  const SUMMARY_LAWS: Array<[string, string]> = [
    [AI_SUMMARY_SHAPE_RULES, "KOPSAVILKUMA FORMA (Nils 17.12"],
    [AI_GAP_FILL_REASONING_RULES, "ROBU AIZPILDĪŠANA"],
    [AI_ACTIONABLE_NEXT_STEP_RULES, "NĀKAMAIS SOLIS (kopsavilkums)"],
    [AI_DAMAGE_WEIGHED_SENTENCE_RULES, "BOJĀJUMI KOPSAVILKUMĀ"],
    [AI_NUMBER_ONCE_RULES, "SKAITĻI VIENREIZ"],
    [AI_NO_SOURCE_NAMES_IN_SYNTHESIS_RULES, "BEZ AVOTU NOSAUKUMIEM (kopsavilkums)"],
  ];

  it("kopsavilkuma likumi ir tikai kopsavilkuma promptā, katrs vienreiz", () => {
    for (const [rule, marker] of SUMMARY_LAWS) {
      expect(rule).toContain(marker);
      expect(count(AI_SUMMARY_ANALYSIS_SYSTEM, marker), marker).toBe(1);
      expect(count(AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, marker), marker).toBe(0);
      expect(count(AI_INSPECTION_RECOMMENDATIONS_SYSTEM, marker), marker).toBe(0);
    }
  });

  it("forma: secinājums pirmais, B2B bez risku rindkopas, bez „Fakti / Rekomendācija”", () => {
    expect(AI_SUMMARY_SHAPE_RULES).toContain("Secinājums ir PIRMAIS");
    expect(AI_SUMMARY_SHAPE_RULES).toContain("„VARIANTS: B2B” - šīs rindkopas NAV");
    expect(AI_SUMMARY_ANALYSIS_SYSTEM).not.toMatch(/STRUKTŪRA \(obligāti\):[\s\S]*„Fakti” — VIENA rindkopa/);
    expect(checkSummaryShape("Fakti\nAuto reģistrēts 2016. gadā.\n\nRekomendācija\nPārbaudīt.")).toContain("headings");
  });

  it("robu aizpilda aprēķins kodā: 7 000 -> 43 143 km = ap 3 000 km gadā (modelis nerēķina)", () => {
    const block = formatMileageRateBlock(
      buildMileageRateSegments(
        [
          { date: "02.2012", km: 11 },
          { date: "01.2014", km: 7000 },
          { date: "03.2026", km: 43143 },
        ],
        { firstRegDate: "02.2012" },
      ),
    );
    expect(block).toContain("7 000 km -> 43 143 km = 36 143 km 12,2 gados, ap 3 000 km gadā");
    expect(AI_GAP_FILL_REASONING_RULES).toContain("NEKAD nenosauc tikai par „datu pārtraukumu”");
    expect(AI_GAP_FILL_REASONING_RULES).toContain("„Par N km vairāk” vienmēr kopā ar km gadā");
  });
});

describe("sadales piedziņa tikai no tabulas + koda kaites pirmās (17.12, Golf CGGA)", () => {
  it("AI_TIMING_DRIVE_RULES ir risku (v1 + v2), apskates un kopsavilkuma promptā, katrs vienreiz; citur nav", () => {
    const marker = "SADALES PIEDZIŅA (Nils 17.12)";
    expect(AI_TIMING_DRIVE_RULES).toContain(marker);
    for (const p of [AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, AI_TECH_RISK_V2_TEXT_SYSTEM, AI_INSPECTION_RECOMMENDATIONS_SYSTEM, AI_SUMMARY_ANALYSIS_SYSTEM]) {
      expect(count(p, marker)).toBe(1);
    }
    expect(count(AI_MILEAGE_COMMENT_SYSTEM, marker)).toBe(0);
  });

  it("AI_CODE_KNOWN_ISSUES_FIRST_RULES tikai risku promptos", () => {
    const marker = "KODA PROBLĒMAS PIRMĀS (Nils 17.12)";
    expect(AI_CODE_KNOWN_ISSUES_FIRST_RULES).toContain("code_known_issues[]");
    expect(count(AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, marker)).toBe(1);
    expect(count(AI_TECH_RISK_V2_TEXT_SYSTEM, marker)).toBe(1);
    expect(count(AI_SUMMARY_ANALYSIS_SYSTEM, marker)).toBe(0);
    expect(count(AI_INSPECTION_RECOMMENDATIONS_SYSTEM, marker)).toBe(0);
  });

  it("AI_RISK_NO_KM_RANGE_RULES (Nils 17.12) risku v1/v2 un apskates promptos, ne kopsavilkumā", () => {
    const marker = "BEZ KM DIAPAZONIEM PROBLĒMĀM (Nils 17.12)";
    expect(AI_RISK_NO_KM_RANGE_RULES).toContain("šajā nobraukuma posmā");
    expect(count(AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, marker)).toBe(1);
    expect(count(AI_TECH_RISK_V2_TEXT_SYSTEM, marker)).toBe(1);
    expect(count(AI_INSPECTION_RECOMMENDATIONS_SYSTEM, marker)).toBe(1);
    expect(count(AI_SUMMARY_ANALYSIS_SYSTEM, marker)).toBe(0);
  });

  it("kopsavilkums saņem to pašu tabulas bloku: CGGA = zobsiksna; «ķēde» kopsavilkumā ir kļūda", () => {
    const fact = lookupTimingDrive("CGGA");
    expect(fact?.drive).toBe("belt");
    const block = timingDrivePromptBlock(fact, "CGGA");
    const prompt = summaryShapePromptBlocks({
      variant: "PRIVĀTS",
      closingBlock: "",
      nextStepBlock: "",
      technicalRisksPlain: "",
      timingDriveBlock: block,
    });
    expect(prompt).toContain(block);
    expect(prompt).toContain("«ķēde» šim dzinējam NELIETO");
    const bad = checkTimingDriveText("Šim dzinējam vecuma dēļ jāseko sadales ķēdes stāvoklim.", fact, "CGGA");
    expect(bad.some((i) => i.level === "E")).toBe(true);
    expect(timingDrivePromptBlock(lookupTimingDrive("ZZZZ"), "ZZZZ")).toContain("NAV PĀRBAUDĪTA");
  });
});

describe("noņemts no uzskaites nav izvests (09.12)", () => {
  it("kanons un faktu lapas rinda aizliedz «izvests», ja avots to nesaka", () => {
    expect(AI_DEREGISTERED_NOT_EXPORT_RULES).toContain("„izvests / eksportēts / izvešana” tikai, ja avots to tieši saka");
    expect(CSDD_REMOVED_NOT_EXPORT_FACT_LV).toContain("nerakstīt «izvests»");
  });
});

describe("eļļas intervāls: piebilde (26.11) + OEM tikai, ja droši (06.12)", () => {
  it("eļļas lauks: «nav droši zināms» un piebildi pievieno kods", () => {
    const oil = aiAutoRecordsOilIntervalSystemPrompt();
    expect(oil).toContain("„Ražotāja intervāls: nav droši zināms”");
    expect(oil).toContain("see EĻĻAS INTERVĀLS");
    expect(AI_OIL_INTERVAL_DISCLAIMER_RULES).toContain("nenozīmē, ka eļļas maiņa nav veikta");
  });

  it("AI teksts ar pārsniegumu bez piebildes -> kods pievieno «Tas nenozīmē, ka eļļas maiņa nav veikta» vienreiz", () => {
    const ai = "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls no 12.03.2019 līdz 20.06.2021 pārsniedz ražotāja intervālu.";
    const out = ensureOilIntervalNotes(ai, [{ fromDate: "12.03.2019", toDate: "20.06.2021", genericDates: [] }], "lv");
    expect(oilNotSkippedNotePresent(out)).toBe(true);
    expect(count(out, "Tas nenozīmē, ka eļļas maiņa nav veikta")).toBe(1);
    const again = ensureOilIntervalNotes(out, [{ fromDate: "12.03.2019", toDate: "20.06.2021", genericDates: [] }], "lv");
    expect(count(again, "Tas nenozīmē, ka eļļas maiņa nav veikta")).toBe(1);
  });

  it("VW Crafter (WV1): OEM noklusējuma nav, intervāls «nav droši zināms»; vieglajam VAG LongLife paliek", () => {
    const crafter = { vin: "WV1ZZZSYZL9000001", descriptions: ["Volkswagen Crafter 2.0 TDI"], fuel: ["Diesel"] };
    expect(defaultOemOilIntervalForVehicle(crafter)).toBeNull();
    expect(oemOilIntervalUncertainForVehicle(crafter)).toBe(true);
    const golf = { vin: "WVWZZZAUZHW000001", descriptions: ["Volkswagen Golf 2.0 TDI"], fuel: ["Diesel"] };
    expect(oemOilIntervalUncertainForVehicle(golf)).toBe(false);
    expect(defaultOemOilIntervalForVehicle(golf)?.km).toBe(30_000);
  });
});

describe("odometra korekcija (03.12)", () => {
  it("provizoriskā tikai posmam ≥6 mēn., aprēķinā max 24 mēn.", () => {
    expect(ODOMETER_CORRECTION_MIN_GAP_MONTHS).toBe(6);
    expect(ODOMETER_CORRECTION_MAX_GAP_MONTHS).toBe(24);
    expect(odometerCorrectionGapCapped({ gapYears: 3, countedGapYears: 2 })).toBe(true);
    expect(odometerCorrectionGapCapped({ gapYears: 1.5, countedGapYears: 1.5 })).toBe(false);
  });

  it("nobraukuma lauks korekciju ieliek burtiski no faktiem, pats nerēķina", () => {
    expect(AI_MILEAGE_COMMENT_SYSTEM).toContain("Odometra korekcija (deterministisks aprēķins)");
    expect(AI_MILEAGE_COMMENT_SYSTEM).toContain("pats nerēķini");
  });
});

describe("risku sadaļa: tikai risks (16.12)", () => {
  it("viena konstante gan v1, gan v2 tehnisko risku promptā; citos laukos nav", () => {
    expect(count(AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM, AI_RISK_SECTION_ONLY_RISK_RULES)).toBe(1);
    expect(count(AI_TECH_RISK_V2_TEXT_SYSTEM, AI_RISK_SECTION_ONLY_RISK_RULES)).toBe(1);
    expect(AI_INSPECTION_RECOMMENDATIONS_SYSTEM).not.toContain("TIKAI RISKS (Nils 16.12)");
    expect(AI_SUMMARY_ANALYSIS_SYSTEM).not.toContain("TIKAI RISKS (Nils 16.12)");
  });

  it("«servisa vēsturē nav atrodams» un klātienes soļi izmesti, risks paliek", () => {
    const bad =
      "Divmasu spararats\nŠim dzinējam divmasu spararata nolietojums ir paaugstināts risks pēc 200 000 km. Servisa vēsturē spararata maiņa nav atrodama. Jāpārbauda testa braucienā.";
    const out = stripRiskSectionAbsenceAndInspection(bad);
    expect(out).toContain("paaugstināts risks pēc 200 000 km");
    expect(out).not.toMatch(/nav atrodama/);
    expect(out).not.toMatch(/testa braucienā/);
  });
});

describe("jauns auto garantijā (08.12)", () => {
  it("akcents virsbūve ar krāsas mērītāju, ne dzinējs / testa brauciens", () => {
    expect(AI_NEW_CAR_WARRANTY_RULES).toContain("krāsas biezuma mērītāju");
    expect(AI_NEW_CAR_WARRANTY_RULES).toContain("Neakcentē dzinēja / kārbas pārbaudi, testa braucienu");
  });
});

describe("dīlera pārklājums - vecākais gads (03.12)", () => {
  it("min(vecākais modeļa gads ar datiem, bestFromYear)", () => {
    const stats = { oldestModelYearWithData: 2005, bestFromYear: 2012 } as unknown as DealerKbMake;
    expect(dealerKbOldestYear(stats)).toBe(2005);
    expect(dealerKbOldestYear({ oldestModelYearWithData: null, bestFromYear: 2012 } as unknown as DealerKbMake)).toBe(2012);
  });
});

describe("critic sargi likumiem bez AI sarga (17.12, 3. daļa)", () => {
  const ctx = { evidenceText: "CSDD: noņemts no uzskaites 12.03.2019", intermediary: false };
  const run = (id: string, text: string, c = ctx) => runDeterministicCritic([{ id, label: id, text }], c);

  it("TODO 1: «izvests» bez eksporta avotos -> «noņemts no uzskaites»; ar CSDD «Eksports» - paliek", () => {
    const f = run("summary", "Auto izvests no Latvijas 2019. gadā.");
    expect(f[0]?.kind).toBe("fakts");
    expect(f[0]?.replace).toBe("Auto noņemts no uzskaites 2019. gadā.");
    expect(run("summary", "Auto izvests no Latvijas 2019. gadā.", { evidenceText: "CSDD: Eksports 2019", intermediary: false })).toEqual([]);
  });

  it("TODO 4: avotu skaits («31 avots», «~30 avotu») -> ieteikums dzēst", () => {
    expect(run("summary", "Atskaite balstīta uz 31 avotu datiem.")[0]?.kind).toBe("verdikts");
    expect(run("summary", "Pārbaudīti ~30 avoti.")[0]?.kind).toBe("verdikts");
  });

  it("TODO 5: «eļļas maiņa nav veikta / izlaista» kopsavilkumā / apskatē -> likums; eļļas laukā nē", () => {
    expect(run("summary", "Eļļas maiņa 2022. gadā izlaista.")[0]?.kind).toBe("likums");
    expect(run("inspection", "Eļļas maiņa nav veikta kopš 2021. gada.")[0]?.kind).toBe("likums");
    expect(run("dealer_oil", "Eļļas maiņa nav veikta kopš 2021. gada.").filter((x) => x.kind === "likums")).toEqual([]);
  });

  it("TIKAI RISKS: «Stiprās puses» risku sadaļā -> dzēst", () => {
    expect(run("technical_risks", "Stiprās puses\nUzticams dzinējs.\n\nDSG\nRisks pēc 120 000 km.")[0]?.kind).toBe("likums");
  });

  it("18.12: «izvests» tiek ķerts arī, ja faktu lapā ir instrukcija «nerakstīt «izvests» / «eksports»» (agrāk sargs izslēdzās)", () => {
    const evidenceText = `- Reģistrācijas statuss: noņemts no uzskaites. ${CSDD_REMOVED_NOT_EXPORT_FACT_LV}`;
    const f = run("summary", "Auto izvests no Latvijas 2019. gadā.", { evidenceText, intermediary: false });
    expect(f[0]?.replace).toBe("Auto noņemts no uzskaites 2019. gadā.");
  });

  it("18.12: ekspertlauku pēcfiltrs «izvests» bez eksporta avotos pārraksta automātiski", () => {
    const sourceText = `CSDD: noņemts no uzskaites 12.03.2019. ${CSDD_REMOVED_NOT_EXPORT_FACT_LV}`;
    expect(applyExpertFieldGuards("Auto 2019. gadā izvests no Latvijas.", { sourceText })).toBe(
      "Auto 2019. gadā noņemts no uzskaites.",
    );
  });

  it("18.12: «eksperts», pirkuma verdikts, remonta EUR sintēzes laukā -> ieteikumi; secinājuma teikums paliek", () => {
    expect(run("summary", "Eksperta vērtējumā auto ir kārtībā.")[0]?.kind).toBe("likums");
    expect(run("summary", "Auto iesakām iegādāties.")[0]?.kind).toBe("verdikts");
    expect(run("summary", REPORT_CLOSING_TEXT.clear)).toEqual([]);
    expect(run("technical_risks", "Turbīnas nomaiņa izmaksā ap 2 500 €.")[0]?.kind).toBe("likums");
    expect(run("incidents", "Apdrošināšanas izmaksa 2 500 €.")).toEqual([]);
  });

  it("18.12: eļļas laukā pārsniegums bez piebildes -> ieteikums pievienot kanonisko piebildi", () => {
    const f = run("dealer_oil", "Intervāls 2019-2021 pārsniedz ražotāja normu.");
    expect(f[0]?.replace).toContain("Tas nenozīmē, ka eļļas maiņa nav veikta");
  });

  it("STARPNIEKU ĶĒDE: «pajautājiet pārdevējam» par vēsturi -> situācija (tikai starpniekam)", () => {
    const t = "Pajautājiet pārdevējam par 2020. gada remontu.";
    expect(run("inspection", t, { ...ctx, intermediary: true })[0]?.kind).toBe("situacija");
    expect(run("inspection", t)).toEqual([]);
  });
});

/*
 * TODO (critic 17.12) - likumi bez deterministiska sarga AI tekstam (pārējiem sargs - lib/ai-critic.ts, testi augstāk):
 * 2. SITUĀCIJAS APZIŅA: vispārīgs princips - deterministiski tikai starpnieku ķēde (pārdevējam jautāt / dokumenti bez
 *    «ja tādi ir»). Pārējo (dokumenti, kas nevar pastāvēt; nolietojums jaunam auto) pārbauda AI critic (karogs
 *    AI_CRITIC_ENABLED) un Opus noslēguma pārbaude ar SITUĀCIJAS KARTI.
 * 3. JAUNS AUTO: nav sarga, kas jaunam auto garantijā izmet dzinēja / kārbas / testa brauciena rindkopas (AI critic).
 * Ne-AI likumi (šeit netestēti): maksas avotu skaits PDF 1. lapā (CSDD + dīlera dati = maksas, lib/pdf-report-top.ts);
 * avotu nosaukumi «Ieteicams piedāvāt» tekstos - deterministiski, sk. lib/quick-eval-auto-core.test.ts (QUICK_EVAL_SOURCE_NAME_RE);
 * bez krāsainiem burtiem - dizaina likums, AI tekstu neskar (eļļas promptā «do not write colour words»).
 */

// -------------------------------------------------------------------------------------------
// 22.12 - likumi kā formulas, 2. daļa: vienam likumam aprēķins pirms AI + pārbaude pēc AI + pirms PDF
// -------------------------------------------------------------------------------------------

describe("22.12: likumi ar pasūtījuma aprēķiniem", () => {
  /** Izdomāts VW Crafter: dīlera ieraksti ir, ražotāja eļļas intervāls nav droši zināms. */
  function crafterBlocks() {
    const b = createDefaultSourceBlocks();
    b.csdd = { ...b.csdd, makeModel: "VW CRAFTER", comments: "Nav piemērojams - auto nav reģistrēts LV." };
    b.auto_records = {
      ...b.auto_records,
      serviceHistory: [
        { date: "12.03.2021", odometer: "40 000", country: "Vācija" },
        { date: "05.09.2023", odometer: "98 000", country: "Nīderlande" },
      ],
      serviceWorks: [
        { date: "12.03.2021", odometer: "40 000", works: "Motoreļļas un eļļas filtra maiņa" },
        { date: "05.09.2023", odometer: "98 000", works: "Motoreļļas un eļļas filtra maiņa" },
      ] as typeof b.auto_records.serviceWorks,
      outvinReport: { vehicleInfo: { vinCode: "WV1ZZZSYZL9000001", model: "Volkswagen Crafter 2.0 TDI", fuel: "Diesel" } } as typeof b.auto_records.outvinReport,
    };
    b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "Pārdod autoplacis, tikko ievests no Nīderlandes." };
    return b;
  }
  const order = () => buildLawOrderContext({ sourceBlocks: crafterBlocks(), vin: "WV1ZZZSYZL9000001" });
  const lint = (label: string, text: string, ctx = order()) =>
    checkAiCommentLint([{ label, text }], { totalLossFound: false, order: ctx }).map((f) => f.id);

  it("eļļa: faktu lapa «nav droši zināms» -> pēcfiltrs izņem OEM skaitli, critic un pirms PDF brīdina", () => {
    const facts = buildCanonicalFacts({ vin: null, sourceBlocks: crafterBlocks() });
    expect(facts.sheet).toContain("Ražotāja intervāls: nav droši zināms");
    const oilOemUnknown = oilOemUnknownFromFacts(facts);
    expect(oilOemUnknown).toBe(true);
    const bad = "Ražotāja eļļas maiņas intervāls ir 30 000 km. Virsbūve jāmēra.";
    expect(applyExpertFieldGuards(bad, { oilOemUnknown })).toBe("Virsbūve jāmēra.");
    expect(runDeterministicCritic([{ id: "summary", label: "s", text: bad }], { evidenceText: "", intermediary: false, oilOemUnknown })[0]?.kind).toBe("nepamatots");
    for (const label of ["Kopsavilkums", "Risku analīze", "Ieteikumi klātienes apskatei"]) expect(lint(label, bad)).toContain("law_oil_oem_unknown");
  });

  it("27.12: pazudis gadskaitlis («… ieraksti. gada decembrī») -> pirms PDF brīdina", () => {
    expect(lint("Kopsavilkums", "Datos ir divi ieraksti. gada decembrī fiksēts otrais.")).toContain("law_missing_year");
    expect(lint("Kopsavilkums", "Datos ir divi ieraksti. 2017. gada decembrī fiksēts otrais.")).not.toContain("law_missing_year");
  });

  it("eļļa: pārsniegums kopsavilkumā saņem «Tas nenozīmē …», pirms PDF bez piebildes brīdina; nobraukums nav eļļa", () => {
    const t = "Eļļas maiņas intervāls 2022. gadā ir pārsniegts.";
    expect(oilNotSkippedNotePresent(applyExpertFieldGuards(t))).toBe(true);
    expect(lint("Kopsavilkums", t)).toContain("law_oil_note_missing");
    expect(lint("Kopsavilkums", "Nobraukums pārsniedz 300 000 km.")).toEqual([]);
  });

  it("starpnieku ķēde: pirms PDF brīdina arī avota komentārā; dokumentus lūgt drīkst", () => {
    expect(order().intermediary).toBe(true);
    expect(lint("AutoDNA", "Pajautājiet pārdevējam par 2021. gada remontu.")).toContain("law_intermediary_ask");
    expect(lint("AutoDNA", "Lūdziet pārdevējam importa dokumentus, ja tādi ir.")).toEqual([]);
  });

  it("B2B: risku, apskates un sludinājuma teksts brīdina tikai, ja tas drukājas; privātam - nē", () => {
    const b2b = (pdfVisibility?: Parameters<typeof buildLawOrderContext>[0]["pdfVisibility"]) => {
      const b = crafterBlocks();
      b.listing_analysis = { ...b.listing_analysis, sellerPortrait: "Autoplacis ar atsauksmēm." };
      return buildLawOrderContext({ sourceBlocks: b, vin: null, notes: "B2B business · partner_id=p_1", pdfVisibility });
    };
    const fields = [
      { label: "Risku analīze", text: "Turbīna: šajā nobraukuma posmā var parādīties noplūde." },
      { label: "Ieteikumi klātienes apskatei", text: "Virsbūve jāmēra ar krāsas biezuma mērītāju." },
    ];
    const run = (ctx: ReturnType<typeof b2b>) =>
      checkAiCommentLint(fields, { totalLossFound: false, order: ctx }).filter((f) => f.id === "law_b2b_field").length;
    expect(run(b2b())).toBe(3);
    expect(run(b2b({ irissTechnicalRisks: false, irissInspection: false, irissSummary: true, sludinajums: false }))).toBe(0);
    expect(run(order())).toBe(0);
  });

  it("«nav zādzības / atsaukumu»: bez datiem brīdina, ar atbildējušu VIN SCAN avotu - nē; bloķēts avots nav pārbaude", () => {
    const t = "Neizpildītu atsaukumu nav.";
    const scan = (status: "none" | "blocked") =>
      buildLawOrderContext({
        sourceBlocks: crafterBlocks(),
        vin: null,
        vinScan: { indicators: [{ id: "nhtsa_recalls", label: "NHTSA", country: "US", status, summary: "", detail: "", openUrl: null }] },
      });
    expect(lint("Kopsavilkums", t)).toContain("law_unchecked_recall");
    expect(lint("Kopsavilkums", t, scan("blocked"))).toContain("law_unchecked_recall");
    expect(lint("Kopsavilkums", t, scan("none"))).not.toContain("law_unchecked_recall");
  });

  it("odometra korekcija: fakti no pasūtījuma, tekstā cits skaitlis -> brīdina", () => {
    const b = createDefaultSourceBlocks();
    const km = [["01.05.2016", "150 000"], ["01.05.2017", "170 000"], ["01.05.2018", "190 000"], ["01.05.2019", "210 000"], ["01.05.2020", "120 000"], ["01.05.2022", "145 000"], ["01.05.2024", "170 000"]];
    b.csdd = { ...b.csdd, mileageHistory: km.map(([date, odometer]) => ({ date, odometer, country: "Latvija" })) } as typeof b.csdd;
    const ctx = buildLawOrderContext({ sourceBlocks: b, vin: null });
    expect(ctx.odometer.odometerCorrection?.provableKm).toBe(90_000);
    expect(lint("NOBRAUKUMA VĒSTURES KOMENTĀRS", formatOdometerCorrectionClientTextLv(ctx.odometer.odometerCorrection!), ctx)).toEqual([]);
    expect(lint("NOBRAUKUMA VĒSTURES KOMENTĀRS", "Odometra korekcija ir vismaz 130 000 km.", ctx)).toEqual(["law_odometer_correction_km"]);
  });

  it("tirgus: tekstā citas dienas nekā kodā -> brīdina", () => {
    const b = crafterBlocks();
    b.tirgus = { ...b.tirgus, listingCreated: "22.11.2026" };
    const ctx = buildLawOrderContext({ sourceBlocks: b, vin: null, now: new Date("2026-12-22T10:00:00Z") });
    expect(lint(SOURCE_BLOCK_LABELS.tirgus, "Auto ir pārdošanā 90 dienas.", ctx)).toEqual(["law_market_numbers"]);
    expect(lint(SOURCE_BLOCK_LABELS.tirgus, "Auto ir pārdošanā 30 dienas.", ctx)).toEqual([]);
  });

  it("etaloni (labie AI komentāri + Nila rediģētās atskaites) - nevienas viltus trauksmes", () => {
    const fewShot = readFileSync(path.join(process.cwd(), "data/kb/examples/04-few-shot-paraugi.md"), "utf8");
    const texts = [...golden.filter((g) => g.expectPass).map((g) => g.text), ...bmwFixtureTexts(), fewShot, REPORT_CLOSING_TEXT.clear, REPORT_CLOSING_TEXT.clear_with_recommendations];
    expect(texts.length).toBeGreaterThan(10);
    for (const t of texts) {
      expect(findOilExceededClaims(t)).toEqual([]);
      expect(findSellerHistoryAsks(t)).toEqual([]);
      expect(findUncheckedNegativeClaims(t, "")).toEqual([]);
      expect(stripOemOilIntervalClaims(t) === t || t === fewShot).toBe(true);
    }
    // Vienīgais OEM intervāls etalonos ir īsts apgalvojums (auto ar zināmu intervālu).
    expect(findOemOilIntervalClaims(fewShot)).toHaveLength(1);
  });
});

// -------------------------------------------------------------------------------------------
// 18.12 (Nils, BMW 530d): tempa anomālijas - deterministiska noteikšana, ne prompti
// -------------------------------------------------------------------------------------------

/** Izdomāts BMW 530d (tie paši skaitļi kā prod gadījumā, bez VIN / personas datiem). */
const BMW_530D_READINGS = [
  { date: "15.06.2018", km: 70000 },
  { date: "15.06.2019", km: 97000 },
  { date: "15.06.2020", km: 124000 },
  { date: "15.06.2021", km: 129000 },
  { date: "15.06.2022", km: 133900 },
  { date: "15.06.2023", km: 155000 },
  { date: "15.06.2024", km: 176000 },
];

function bmw530dBlocks() {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...b.csdd,
    makeModel: "BMW 530D",
    firstRegistration: "10.03.2016",
    mileageHistory: BMW_530D_READINGS.map((r) => ({ date: r.date, odometer: String(r.km), country: "Latvija" })),
  } as typeof b.csdd;
  return b;
}

const BMW_CALM_COMMENT =
  "Nobraukuma vēsture ir loģiska un augoša. No 2020. līdz 2022. gadam bija mierīgs lietošanas posms. Pēdējais rādījums 15.06.2024 ir 176 000 km.";

describe("tempa anomālijas (18.12, BMW 530d) - kods aprēķina, AI tikai noformē", () => {
  it("BMW: 06.2020-06.2022 tikai 9 900 km (ap 5 000 km gadā) pret 27 000 pirms un 21 000 pēc", () => {
    const [a, ...rest] = detectMileageRateAnomalies(BMW_530D_READINGS, { firstRegDate: "10.03.2016" });
    expect(rest).toHaveLength(0);
    expect(a).toMatchObject({
      kind: "low",
      fromLabel: "06.2020",
      toLabel: "06.2022",
      km: 9900,
      ratePerYear: 5000,
      beforeRatePerYear: 27000,
      afterRatePerYear: 21000,
    });
    const s = mileageRateAnomalySentenceLv(a!);
    expect(s).toContain("No 06.2020 līdz 06.2022 nobraukums pieaudzis tikai par 9 900 km divos gados (ap 5 000 km gadā)");
    expect(s).toContain("neparasti maz");
    expect(s).toContain("2020-2021 pārvietošanās ierobežojumi");
    expect(s).not.toMatch(/mierīg|visticamāk|—|–/);
    for (const part of s.split(/(?<=\.)\s+(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ])/u)) expect(isCodeProtectedSentence(part), part).toBe(true);
  });

  it("BMW: faktu lapa + situācijas karte «OBLIGĀTI pieminēt»", () => {
    const input = { vin: null, sourceBlocks: bmw530dBlocks() };
    const facts = buildCanonicalFacts(input);
    expect(facts.mileageRateAnomalies).toHaveLength(1);
    expect(facts.sheet).toContain("NOBRAUKUMA TEMPA ANOMĀLIJAS");
    const map = buildSituationMap(input, { facts });
    expect(map.text).toContain("OBLIGĀTI pieminēt");
    expect(map.text).toContain("mazs nobraukums 06.2020-06.2022: 9 900 km, ap 5 000 km gadā");
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);
    // Vidējā «intensitāte līdzīga» anomāliju noslēpj - ar anomāliju vērtējuma nav.
    expect(formatRateSummarySentenceLv(facts.mileageRates, { hasRateAnomaly: true })).not.toMatch(/līdzīga/);
  });

  it("BMW: «mierīgs lietošanas posms» -> ārā, kanons iekšā (nobraukuma lauks); idempotents", () => {
    const [a] = detectMileageRateAnomalies(BMW_530D_READINGS, { firstRegDate: "10.03.2016" });
    const out = enforceMileageRateAnomalyText(BMW_CALM_COMMENT, [a!]);
    expect(out).not.toMatch(/mierīgs lietošanas posms/);
    expect(out).toContain(mileageRateAnomalySentenceLv(a!));
    expect(out).toContain("Pēdējais rādījums 15.06.2024 ir 176 000 km.");
    expect(enforceMileageRateAnomalyText(out, [a!])).toBe(out);
    // Modelis pats pareizi pieminējis - teksts netiek mainīts.
    const ok = "No 2020. līdz 2022. gadam nobraukums pieauga tikai par 9 900 km - tas ir neparasti maz.";
    expect(enforceMileageRateAnomalyText(ok, [a!])).toBe(ok);
  });

  it("BMW: kopsavilkums (AUDITS un B2B) - kanons 2. rindkopā; manuāli labots lauks - teksts netiek mainīts", () => {
    const [a] = detectMileageRateAnomalies(BMW_530D_READINGS, { firstRegDate: "10.03.2016" });
    const opening = REPORT_CLOSING_TEXT.clear_with_recommendations;
    const text = `${opening}\n\nAuto reģistrēts 2016. gadā. Nobraukums pieaug vienmērīgi.`;
    for (const variant of ["PRIVĀTS", "B2B"] as const) {
      const out = postprocessSummaryText(text, { variant, rateAnomalies: [a!] });
      expect(out.split("\n\n")[0]).toBe(opening);
      expect(out).toContain("No 06.2020 līdz 06.2022 nobraukums pieaudzis tikai par 9 900 km");
      expect(out).not.toMatch(/pieaug vienmērīgi/);
    }
    const manual = postprocessSummaryText(text, { variant: "PRIVĀTS", rateAnomalies: [a!], manualPlain: text });
    expect(manual).not.toContain("No 06.2020 līdz 06.2022");
  });

  it("BMW: faktu pārbaude pirms PDF - «Nav pieminēts: mazs nobraukums 06.2020-06.2022» un «mierīgs» kā kļūda", () => {
    const facts = buildCanonicalFacts({ vin: null, sourceBlocks: bmw530dBlocks() });
    const calm = checkCommentContradictions({ text: BMW_CALM_COMMENT, field: "mileage", facts }).filter(
      (f) => f.kind === "rate_anomaly_omitted",
    );
    expect(calm).toHaveLength(1);
    expect(calm[0]!.level).toBe("E");
    expect(calm[0]!.message).toMatch(/^Nosaukts par mierīgu/);
    expect(suggestFactCheckFix(calm[0]!)?.mode).toBe("replace");
    const silent = checkCommentContradictions({ text: "Pēdējais rādījums 176 000 km.", field: "summary", facts }).filter(
      (f) => f.kind === "rate_anomaly_omitted",
    );
    expect(silent[0]!.message).toMatch(/^Nav pieminēts: mazs nobraukums 06\.2020-06\.2022/);
    expect(suggestFactCheckFix(silent[0]!)?.preview).toContain("No 06.2020 līdz 06.2022");
    const good = enforceMileageRateAnomalyText(BMW_CALM_COMMENT, facts.mileageRateAnomalies!);
    expect(checkCommentContradictions({ text: good, field: "mileage", facts }).filter((f) => f.kind === "rate_anomaly_omitted")).toHaveLength(0);
    // Citi lauki (piem. avota komentārs) - netiek prasīts.
    expect(checkCommentContradictions({ text: "Pēdējais rādījums 176 000 km.", field: "inspection", facts }).filter((f) => f.kind === "rate_anomaly_omitted")).toHaveLength(0);
  });

  it("Opel Vivaro: kritums 148 053 -> 90 409 km nonāk situācijas kartē «OBLIGĀTI pieminēt»; viltus tempa trauksmes nav", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = { ...b.csdd, makeModel: "OPEL VIVARO", firstRegistration: "14.06.2011" };
    b.autodna = {
      ...b.autodna,
      serviceHistory: [
        { date: "14.03.2014", odometer: "48411", country: "Vācija" },
        { date: "19.05.2015", odometer: "72276", country: "Vācija" },
        { date: "28.10.2016", odometer: "107314", country: "Vācija" },
        { date: "12.01.2018", odometer: "133309", country: "Vācija" },
        { date: "08.08.2018", odometer: "148053", country: "Vācija" },
        { date: "20.03.2020", odometer: "90409", country: "Vācija" },
        { date: "16.03.2022", odometer: "214553", country: "Vācija" },
        { date: "10.04.2024", odometer: "254062", country: "Vācija" },
      ],
    } as typeof b.autodna;
    const input = { vin: null, sourceBlocks: b };
    const facts = buildCanonicalFacts(input);
    expect((facts.odometerLowReadings ?? []).length + facts.rollbacks.length).toBeGreaterThan(0);
    const map = buildSituationMap(input, { facts });
    expect(map.text).toContain("OBLIGĀTI pieminēt");
    expect(map.text).toMatch(/90 409 km/);
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);
    expect(facts.mileageRateAnomalies ?? []).toHaveLength(0);
  });

  it("normāls auto (12 000-18 000 km gadā svārstības) - nav viltus trauksmes", () => {
    const readings = [
      { date: "01.05.2015", km: 15000 },
      { date: "01.05.2016", km: 29000 },
      { date: "01.05.2017", km: 41000 },
      { date: "01.05.2018", km: 59000 },
      { date: "01.05.2019", km: 73000 },
      { date: "01.05.2020", km: 85000 },
      { date: "01.05.2021", km: 97500 },
      { date: "01.05.2022", km: 113000 },
      { date: "01.05.2023", km: 128000 },
    ];
    expect(detectMileageRateAnomalies(readings, { firstRegDate: "01.05.2014" })).toEqual([]);
    const map = buildSituationMap({
      vin: null,
      sourceBlocks: (() => {
        const b = createDefaultSourceBlocks();
        b.csdd = {
          ...b.csdd,
          firstRegistration: "01.05.2014",
          mileageHistory: readings.map((r) => ({ date: r.date, odometer: String(r.km), country: "Latvija" })),
        } as typeof b.csdd;
        return b;
      })(),
    });
    expect(map.text).not.toContain("OBLIGĀTI pieminēt");
  });

  it("jauns auto (2 gadi) un mazs pirmais posms no 1. reģistrācijas - nav trauksmes", () => {
    expect(
      detectMileageRateAnomalies(
        [
          { date: "01.03.2025", km: 1500 },
          { date: "01.09.2025", km: 9000 },
          { date: "01.06.2026", km: 30000 },
        ],
        { firstRegDate: "01.09.2024" },
      ),
    ).toEqual([]);
    // Vecāks auto: pirmie 2 gadi dīlera / mazs nobraukums - nav anomālija.
    expect(
      detectMileageRateAnomalies(
        [
          { date: "01.03.2018", km: 3000 },
          { date: "01.03.2019", km: 23000 },
          { date: "01.03.2020", km: 43000 },
          { date: "01.03.2021", km: 62000 },
          { date: "01.03.2022", km: 83000 },
        ],
        { firstRegDate: "01.03.2016" },
      ),
    ).toEqual([]);
  });
});
