import { describe, expect, it } from "vitest";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import {
  EMPTY_REPORT_CLOSING_SIGNALS,
  REPORT_CLOSING_SCENARIOS,
  applyReportOpeningSentence,
  isOldCosmeticDamageOnly,
  reportClosingPromptBlock,
  reportClosingSentence,
  reportClosingSignalsFromFacts,
  resolveReportClosing,
  selectReportClosingScenario,
  type ReportClosingSignals,
} from "@/lib/report-closing-sentence";

const sig = (p: Partial<ReportClosingSignals>): ReportClosingSignals => ({ ...EMPTY_REPORT_CLOSING_SIGNALS, ...p });

describe("report closing scenario", () => {
  it("no signals -> clear (Nila piemēra bāze)", () => {
    expect(resolveReportClosing(sig({})).sentence).toBe(
      "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
    );
  });

  it("one damage record or an alert -> clear with recommendations", () => {
    for (const s of [sig({ reportIncidentCount: 1 }), sig({ damageEvidenceCount: 1 }), sig({ alertCount: 1 }), sig({ suspectedEntryErrorCount: 1 }), sig({ dealerBodyWork: true })]) {
      expect(resolveReportClosing(s).sentence).toBe(
        "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti, bet ir punkti, ko vērts pārbaudīt.",
      );
    }
  });

  it("two or more damage records -> check in person", () => {
    expect(selectReportClosingScenario(sig({ reportIncidentCount: 2 }))).toBe("check_in_person");
    expect(selectReportClosingScenario(sig({ reportIncidentCount: 1, damageEvidenceCount: 3 }))).toBe("check_in_person");
  });

  it("mileage inconsistencies or registry restrictions -> data inconsistency", () => {
    for (const s of [
      sig({ cautiousDropCount: 1 }),
      sig({ odometerAnomaly: true }),
      sig({ carverticalMileageWarning: true }),
      sig({ listingBelowRecordedCount: 1 }),
      sig({ registryRestrictionCount: 1, reportIncidentCount: 3 }),
    ]) {
      expect(selectReportClosingScenario(s)).toBe("data_inconsistency");
    }
  });

  it("rollback or total loss -> serious, with the actual reason named", () => {
    expect(resolveReportClosing(sig({ rollbackCount: 1, alertCount: 2 })).sentence).toBe(
      "Datos fiksēts nobraukuma samazinājums, tāpēc pirms lēmuma par automašīnas iegādi visi apstākļi rūpīgi jāizvērtē.",
    );
    expect(resolveReportClosing(sig({ totalLoss: true })).sentence).toContain("fiksēts pilnīgs zaudējums,");
    expect(resolveReportClosing(sig({ totalLoss: true, rollbackCount: 2 })).sentence).toContain(
      "fiksēti nobraukuma samazinājums un pilnīgs zaudējums,",
    );
  });

  it("no template is a buy / do-not-buy verdict, no em dash, no source counts", () => {
    const all = REPORT_CLOSING_SCENARIOS.map((sc) => reportClosingSentence(sc, sig({ rollbackCount: 1, totalLoss: true })));
    expect(new Set(all).size).toBe(5);
    for (const t of all) {
      expect(t.startsWith("Kopsavilkums")).toBe(false);
      expect(findPurchaseVerdictHits(t)).toEqual([]);
      expect(t).not.toMatch(/[—–]|eksperts|neiesak|iesakām|\bavot/i);
    }
  });
});

describe("applyReportOpeningSentence (17.12 - secinājums pirmais, beigu «Kopsavilkums:» nav)", () => {
  const OPEN = "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.";

  it("removes an AI-written trailing closing and old headings, puts the conclusion first; idempotent", () => {
    const text = "Fakti\nAuto reģistrēts 2016. gadā.\n\nRekomendācija\nPārbaudīt bremzes.\n\nKopsavilkums: kopumā auto ir labs.";
    const out = applyReportOpeningSentence(text, OPEN);
    expect(out).toBe(`${OPEN}\n\nAuto reģistrēts 2016. gadā.\n\nPārbaudīt bremzes.`);
    expect(applyReportOpeningSentence(out, OPEN)).toBe(out);
    expect(out).not.toMatch(/Kopsavilkums:/);
  });

  it("the model's own paraphrased conclusion (no numbers) is replaced, a fact sentence with numbers stays", () => {
    const golf = "Datos būtiski trūkumi netika konstatēti.\n\nAuto kopš 2012. gada bijis Beļģijā.";
    expect(applyReportOpeningSentence(golf, OPEN)).toBe(`${OPEN}\n\nAuto kopš 2012. gada bijis Beļģijā.`);
    const drop = "Datos fiksēts odometra kritums no 182 000 km (2019) uz 141 000 km (2021).";
    const serious = "Datos fiksēts nobraukuma samazinājums, tāpēc pirms lēmuma par automašīnas iegādi visi apstākļi rūpīgi jāizvērtē.";
    expect(applyReportOpeningSentence(drop, serious)).toBe(`${serious}\n\n${drop}`);
  });

  it("legacy «Kopsavilkums:» prefix in the sentence is dropped", () => {
    expect(applyReportOpeningSentence("Teksts.", `Kopsavilkums: ${OPEN}`)).toBe(`${OPEN}\n\nTeksts.`);
  });
});

describe("veci kosmētiski bojājumi nav «jāpārbauda klātienē» (17.12, Golf etalons)", () => {
  const now = new Date("2026-12-17T00:00:00Z");
  it("3 kosmētiski bojājumi 2013-2014 -> clear, nevis check_in_person", () => {
    const rows = [
      { date: "05.2013", descriptionLv: "Priekšējais bamperis, lokāls" },
      { date: "11.2013", descriptionLv: "Labais priekšējais stūris" },
      { date: "2014", descriptionLv: "Bojājums", amount: "850 €" },
    ];
    expect(isOldCosmeticDamageOnly(rows, now)).toBe(true);
    const s = reportClosingSignalsFromFacts(
      {
        rollbacks: [],
        odometerAnomaly: false,
        carverticalMileageWarning: false,
        registryStatusLines: [],
        reportIncidentCount: 1,
        damageEvidence: { total: 3, hasDealerBodyOrGlassWork: false, rows },
        suspectedEntryErrors: [],
        alertBannerTexts: [],
      },
      now,
    );
    expect(selectReportClosingScenario(s)).toBe("clear");
  });

  it("svaigs, dārgs vai nesošo daļu bojājums - joprojām check_in_person", () => {
    expect(isOldCosmeticDamageOnly([{ date: "2024", descriptionLv: "bamperis" }], now)).toBe(false);
    expect(isOldCosmeticDamageOnly([{ date: "2014", descriptionLv: "bamperis", amount: "4 200 €" }], now)).toBe(false);
    expect(isOldCosmeticDamageOnly([{ date: "2014", descriptionLv: "Nesošā statne, priekšpuse" }], now)).toBe(false);
    expect(isOldCosmeticDamageOnly([{ date: "", descriptionLv: "bamperis" }], now)).toBe(false);
    expect(selectReportClosingScenario(sig({ damageEvidenceCount: 3 }))).toBe("check_in_person");
  });
});

describe("reportClosingSignalsFromFacts", () => {
  it("splits cautious cross-country drops from real rollbacks and counts only restriction lines", () => {
    const s = reportClosingSignalsFromFacts({
      rollbacks: [{ crossCountryCautious: true }, {}],
      odometerAnomaly: false,
      carverticalMileageWarning: false,
      listingBelowRecorded: [],
      registryStatusLines: ["Tehniskā apskate nav (CSDD)", "Reģistrācijas ierobežojums (Traficom)"],
      totalLoss: false,
      reportIncidentCount: 1,
      damageEvidence: { total: 2, hasDealerBodyOrGlassWork: false },
      suspectedEntryErrors: [],
      alertBannerTexts: [],
    });
    expect(s.rollbackCount).toBe(1);
    expect(s.cautiousDropCount).toBe(1);
    expect(s.registryRestrictionCount).toBe(1);
    expect(selectReportClosingScenario(s)).toBe("serious");
  });
});

describe("reportClosingPromptBlock", () => {
  it("tells the AI the exact opening sentence, that it is first, and forbids a trailing «Kopsavilkums:»", () => {
    const clear = reportClosingPromptBlock(resolveReportClosing(sig({})));
    expect(clear).toContain("Izvērtējot pieejamos datus, būtiski šķēršļi");
    expect(clear).toContain("1. rindkopa");
    expect(clear).toContain("NEKAD neraksti noslēgumu");
    expect(clear).toContain("nedrīkst apgalvot");
    const rec = reportClosingPromptBlock(resolveReportClosing(sig({ alertCount: 1 })));
    expect(rec).toContain("jānosauc");
  });
});
