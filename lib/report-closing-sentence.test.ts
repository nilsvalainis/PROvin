import { describe, expect, it } from "vitest";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import {
  EMPTY_REPORT_CLOSING_SIGNALS,
  REPORT_CLOSING_SCENARIOS,
  applyReportClosingSentence,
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
      "Kopsavilkums: Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
    );
  });

  it("one damage record or an alert -> clear with recommendations (Nila teikums burtiski)", () => {
    for (const s of [sig({ reportIncidentCount: 1 }), sig({ damageEvidenceCount: 1 }), sig({ alertCount: 1 }), sig({ suspectedEntryErrorCount: 1 }), sig({ dealerBodyWork: true })]) {
      expect(resolveReportClosing(s).sentence).toBe(
        "Kopsavilkums: Izvērtējot pieejamos datus un ievērojot minētās rekomendācijas, būtiski šķēršļi automašīnas iegādei netika konstatēti.",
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
      "Kopsavilkums: Datos fiksēts nobraukuma samazinājums, tāpēc pirms lēmuma par automašīnas iegādi visi apstākļi rūpīgi jāizvērtē.",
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
      expect(t.startsWith("Kopsavilkums: ")).toBe(true);
      expect(findPurchaseVerdictHits(t)).toEqual([]);
      expect(t).not.toMatch(/[—–]|eksperts|neiesak|iesakām|\bavot/i);
    }
  });
});

describe("applyReportClosingSentence", () => {
  it("replaces an AI-written closing paragraph and appends the chosen sentence once", () => {
    const text = "Fakti\nCSDD datos auto reģistrēts 2016. gadā.\n\nKopsavilkums: kopumā auto ir labs.";
    const out = applyReportClosingSentence(text, "Kopsavilkums: X.");
    expect(out).toBe("Fakti\nCSDD datos auto reģistrēts 2016. gadā.\n\nKopsavilkums: X.");
    expect(applyReportClosingSentence(out, "Kopsavilkums: X.")).toBe(out);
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
  it("tells the AI the exact sentence and whether a recommendation part is required", () => {
    const clear = reportClosingPromptBlock(resolveReportClosing(sig({})));
    expect(clear).toContain("Izvērtējot pieejamos datus, būtiski šķēršļi");
    expect(clear).toContain("IZLAID");
    const rec = reportClosingPromptBlock(resolveReportClosing(sig({ alertCount: 1 })));
    expect(rec).toContain("OBLIGĀTA");
  });
});
