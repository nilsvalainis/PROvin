import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { buildDealerFactsBrief, extractDealerFacts } from "@/lib/admin-ai-dealer-facts";
import { buildDealerCodeFactsForPrompt } from "@/lib/dealer-code-facts-prompt";
import { buildDealerReviewScoreInput, scoreDealerReview } from "@/lib/dealer-review-score";
import { buildEngineOilChangeListForPrompt } from "@/lib/engine-oil-prompt-list";
import { buildDealerServiceVisitsHtml } from "@/lib/pdf-dealer-service-visits";
import { serviceTermNote } from "@/lib/service-term-meanings";
import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";

/** Viltoti VIN (publisks repo). */
const NOW = Date.UTC(2026, 11, 3);

function blockOf(vin: string, model: string, fuel: string, works: [string, string, string][]): AutoRecordsBlockState {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = { ...(b.outvinReport as object), vehicleInfo: { vinCode: vin, model, fuel } } as never;
  b.serviceWorks = works.map(([date, odometer, w]) => ({ date, odometer, location: "Dīleris", works: w }));
  return b;
}

const ROWS: [string, string, string][] = [
  ["04.03.2023", "40000", "Regulārā apkope"],
  ["04.03.2025", "83975", "Apkope"],
];
const JOB = { status: "done", refund: null, createdAt: "2026-12-01T10:00:00Z", vin: "", shadowGate: null } as never;
const OIL_TEXT_RE = /eļļ/i;

describe("Elektroauto (BEV): eļļas signālus nerāda (Nils 03.12)", () => {
  const etron = blockOf("WAUZZZGE0LB000001", "Audi e-tron 55 quattro", "Electric", ROWS);
  const bmw = blockOf("WBA5R1C0XLFH00001", "BMW 320d", "Diesel", ROWS);

  it("atsauksmes kartīte: BEV - nevienas eļļas rindas; iekšdedzes auto - paliek", () => {
    const input = buildDealerReviewScoreInput({ autoRecords: etron, job: JOB, nowMs: NOW });
    expect(input.bev).toBe(true);
    expect(input.oilCoveragePct).toBeNull();
    const sc = scoreDealerReview(input);
    const texts = [...sc.reasons.map((r) => r.text), ...sc.audits.reasons];
    expect(texts.filter((t) => OIL_TEXT_RE.test(t))).toEqual([]);

    const ice = scoreDealerReview(buildDealerReviewScoreInput({ autoRecords: bmw, job: JOB, nowMs: NOW }));
    expect(ice.reasons.some((r) => OIL_TEXT_RE.test(r.text))).toBe(true);
  });

  it("konteksts `bev` no visiem avotiem ir noteicošs", () => {
    const input = buildDealerReviewScoreInput({ autoRecords: bmw, job: JOB, nowMs: NOW, context: { bev: true } });
    expect(input.bev).toBe(true);
  });

  it("AI koda fakti un eļļas saraksts: BEV - bez eļļas maiņām un «neatrada»", () => {
    const sb = mergeSourceBlocksWithDefaults({ auto_records: etron } as never);
    expect(sourceBlocksAreBev(sb)).toBe(true);
    const facts = buildDealerCodeFactsForPrompt(sb, NOW);
    expect(facts).toContain("Elektroauto (BEV): dzinēja eļļas nav");
    expect(facts).not.toContain("Dzinēja eļļas maiņas");
    expect(facts).not.toContain("eļļas maiņa iespējama");
    const list = buildEngineOilChangeListForPrompt(sb);
    expect(list).toContain("ELEKTROAUTO (BEV)");
    expect(list).not.toContain("neatrada");

    const iceFacts = buildDealerCodeFactsForPrompt(mergeSourceBlocksWithDefaults({ auto_records: bmw } as never), NOW);
    expect(iceFacts).toContain("Dzinēja eļļas maiņas");
  });

  it("AI dīlera fakti: BEV apkope bez darbiem - bez «eļļas maiņa iespējama»", () => {
    const brief = buildDealerFactsBrief(extractDealerFacts({ autoRecords: etron }));
    expect(brief).toContain("elektroauto - dzinēja eļļas nav");
    expect(brief).not.toContain("eļļas maiņa iespējama");
  });

  it("PDF skaidrojumi: BEV «Service A» - bez motoreļļas", () => {
    expect(serviceTermNote("Service A", "lv", { bev: true })).toBeNull();
    expect(serviceTermNote("Service A", "lv")).toContain("motoreļļa");
    expect(serviceTermNote("Mikrofiltrs", "lv", { bev: true })).toBe("salona filtra maiņa");
    const html = buildDealerServiceVisitsHtml(
      [{ date: "10.01.2024", odometer: "20000", location: "MB", works: "Apkope A." }],
      { lang: "lv", termBev: true },
    );
    expect(html).not.toContain("motoreļļa");
  });
});
