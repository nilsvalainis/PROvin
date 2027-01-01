/**
 * 17.12.2026 (Nils, dīlera PDF BMW X3 F25): dublētā «Lielie mezgli» kartīte, 0 km «Piegāde» grafikā,
 * lielo darbu km no tā paša ieraksta, eļļas piebilde divreiz, treknraksts vārda vidū, prompti.
 * Viltoti dati (repo publisks): nav īstu VIN vai pasūtījumu datu.
 */
import { describe, expect, it, vi } from "vitest";

const captured: { system: string; user: string }[] = [];
vi.mock("@/lib/admin-ai-dispatch", async (orig) => ({
  ...(await orig<object>()),
  adminGenerateExpertText: async (o: { systemInstruction: string; userPrompt: string }) => {
    captured.push({ system: o.systemInstruction, user: o.userPrompt });
    return "Ražotāja intervāls: 30 000 km / 24 mēn.";
  },
}));
vi.mock("@/lib/admin-ai-historical-context", async (orig) => ({
  ...(await orig<object>()),
  buildHistoricalReportsAiContext: async () => "",
}));
vi.mock("@/lib/admin-ai-aggregate-knowledge", async (orig) => ({
  ...(await orig<object>()),
  buildAggregateKnowledgeAiContext: async () => "",
}));

import { extractDealerFactsFromServiceWorks } from "@/lib/admin-ai-dealer-facts";
import { generateSourceCommentWithAi, DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE } from "@/lib/admin-ai-source-comment";
import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { formatServiceWorkOdometer } from "@/lib/auto-records-service-works";
import { stripInlineBoldFromRichHtml } from "@/lib/dealer-comments-review-core";
import { findObviousLowMileageIndices } from "@/lib/mileage-obvious-outliers";
import { ensureOilIntervalNotes, OIL_NOT_SKIPPED_NOTE, type OilExceededInterval } from "@/lib/oil-interval-dealer-notes";
import {
  collectDealerCoverMileagePoints,
  filterDealerCoverPrecisePoints,
} from "@/lib/pdf-dealer-cover-mileage";
import { buildDealerSectionCoverHtml } from "@/lib/pdf-dealer-section-cover";
import { buildDealerServiceVisitsHtml } from "@/lib/pdf-dealer-service-visits";
import { buildDealerMajorWorksHtml, buildDealerVisitSummaryCardHtml } from "@/lib/pdf-dealer-timeline";

const NOW = Date.UTC(2026, 11, 17);

/** X3 tipa dati: «Piegāde» ar 0 km starp ~94 000 km rādījumiem. */
const X3_ROWS: AutoRecordsServiceWorkRow[] = [
  { date: "20.11.2018", odometer: "129604", location: "BMW", works: "Dzinēja eļļas maiņa" },
  { date: "22.02.2019", odometer: "", location: "BMW", works: "Windschutzscheibe ersetzt" },
  { date: "09.06.2020", odometer: "94269", location: "BMW", works: "EGR dzesētājs nomainīts" },
  { date: "03.04.2020", odometer: "0", location: "BMW", works: "Piegāde" },
  { date: "10.05.2021", odometer: "150000", location: "BMW", works: "Apkope" },
];
const X3_NORMAL: AutoRecordsServiceWorkRow[] = [
  { date: "05.01.2018", odometer: "90000", location: "BMW", works: "Apkope" },
  { date: "20.11.2018", odometer: "94000", location: "BMW", works: "Dzinēja eļļas maiņa" },
  { date: "03.04.2020", odometer: "0", location: "BMW", works: "Piegāde" },
  { date: "10.05.2021", odometer: "110000", location: "BMW", works: "Apkope" },
  { date: "10.05.2022", odometer: "125000", location: "BMW", works: "Apkope" },
];

function cover(rows: AutoRecordsServiceWorkRow[]): string {
  const facts = extractDealerFactsFromServiceWorks(rows);
  return buildDealerSectionCoverHtml({
    makeModel: "BMW X3",
    serviceWorks: rows,
    lang: "lv",
    renderSpan: (info) => buildDealerVisitSummaryCardHtml(rows, info, facts, "lv", null, NOW),
  });
}

describe("1) 1. lapas kartīte «Lielie mezgli» nav", () => {
  it("vāka kartītē nav «Lielie mezgli», palikušas 3 vienmērīgas kartītes", () => {
    const html = cover(X3_NORMAL);
    expect(html.toUpperCase()).not.toContain("LIELIE MEZGLI");
    expect(html.match(/class="pdf-dsum__fact[ "]/g)?.length).toBe(3);
  });
  it("bloks «Lielie darbi» paliek", () => {
    const facts = extractDealerFactsFromServiceWorks(X3_ROWS);
    expect(buildDealerMajorWorksHtml(facts, "lv")).toContain("Lielie darbi");
  });
});

describe("2) 0 km un neiespējami rādījumi nav grafikā", () => {
  it("0 km «Piegāde» starp ~94 000 un 110 000 km tiek izslēgts no punktiem un skaita", () => {
    const pts = collectDealerCoverMileagePoints(X3_NORMAL);
    expect(pts.some((p) => p.km === 0)).toBe(true);
    const series = filterDealerCoverPrecisePoints(pts);
    expect(series.precise.some((p) => p.km === 0)).toBe(false);
    expect(series.precise.length).toBe(4);
    expect(series.excludedCount).toBeGreaterThanOrEqual(1);
    expect(cover(X3_NORMAL)).toContain("4 precīzi rādījumi");
  });
  it("krasi zemāks rādījums, kas atgriežas līmenī, ir izlēcējs; sākuma 4 km un patiess kritums - nē", () => {
    expect([...findObviousLowMileageIndices([{ km: 90000 }, { km: 5000 }, { km: 91000 }])]).toEqual([1]);
    expect(findObviousLowMileageIndices([{ km: 4 }, { km: 52000 }]).size).toBe(0);
    expect(findObviousLowMileageIndices([{ km: 90000 }, { km: 5000 }, { km: 6000 }]).size).toBe(0);
  });
  it("servisa vēsturē 0 km ierakstam nav «0 km» birkas, ir «km nav norādīts»", () => {
    const html = buildDealerServiceVisitsHtml(X3_NORMAL, { lang: "lv" });
    expect(html).toContain("Piegāde");
    expect(html).not.toMatch(/>0 km</);
    expect(html).toContain("km nav norādīts");
    expect(formatServiceWorkOdometer("0")).toBe("");
    expect(formatServiceWorkOdometer("94269")).toBe("94 269 km");
  });
});

describe("3) lielo darbu km tikai no paša ieraksta", () => {
  it("ieraksts bez km nesaņem km no cita ieraksta (129 604 km pieder 20.11.2018)", () => {
    const facts = extractDealerFactsFromServiceWorks(X3_ROWS);
    const glass = facts.rows.find((r) => r.date === "22.02.2019")!;
    expect(glass.odometerKm).toBeNull();
    const html = buildDealerMajorWorksHtml(facts, "lv");
    expect(html).toContain("22.02.2019");
    expect(html).not.toContain("129 604");
  });
  it("ar savu km - savs km", () => {
    const rows = X3_ROWS.map((r) => (r.date === "22.02.2019" ? { ...r, odometer: "131000" } : r));
    const html = buildDealerMajorWorksHtml(extractDealerFactsFromServiceWorks(rows), "lv");
    expect(html).toContain("131 000 km");
  });
});

describe("4) eļļas piebilde vienu reizi, bez treknraksta vārda vidū", () => {
  const exceeded: OilExceededInterval[] = [{ fromDate: "20.11.2018", toDate: "10.05.2021", genericDates: [] }];
  const count = (t: string) => (t.match(/nenozīmē, ka eļļas maiņa nav veikta/giu) ?? []).length;

  it("AI jau uzrakstījis līdzvērtīgu teikumu (bez «neatkarīgā servisa») - sargs nepieliek otru", () => {
    const ai =
      "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls 2018-2021 ir garāks par ražotāja intervālu. Tas gan nenozīmē, ka eļļas maiņa nav veikta.";
    const out = ensureOilIntervalNotes(ai, exceeded, "lv");
    expect(count(out)).toBe(1);
    expect(out).toContain(OIL_NOT_SKIPPED_NOTE.lv);
  });
  it("AI teikums ar kanonisko tekstu (citas atstarpes / defise) - arī viena reize", () => {
    const ai = `Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls pārsniegts. ${OIL_NOT_SKIPPED_NOTE.lv.replace(" - ", "  –  ")}`;
    expect(count(ensureOilIntervalNotes(ai, exceeded, "lv"))).toBe(1);
  });
  it("bez AI piebildes sargs pieliek tieši vienu, un atkārtots izsaukums nedublē", () => {
    const ai = "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls pārsniegts.";
    const once = ensureOilIntervalNotes(ai, exceeded, "lv");
    expect(count(once)).toBe(1);
    expect(count(ensureOilIntervalNotes(once, exceeded, "lv"))).toBe(1);
  });
  it("HTML tekstā aizvietojums arī dod vienu piebildi", () => {
    const html = "Intervāls pārsniegts.<br><br>Tas gan nenozīmē, ka eļļas maiņa nav veikta.";
    expect(count(ensureOilIntervalNotes(html, exceeded, "lv"))).toBe(1);
  });

  it("treknraksts vārda vidū noņemts, virsraksts paliek", () => {
    const html =
      "<strong>Eļļas maiņu regularitāte</strong><br />Intervāli starp <strong>dzinēja</strong> eļļas maiņām ir 20 000 km.<br /><br /><strong>Dzinējs</strong><br />Teksts ar <b>treknu</b> vārdu.";
    const out = stripInlineBoldFromRichHtml(html);
    expect(out).toContain("<strong>Eļļas maiņu regularitāte</strong><br />");
    expect(out).toContain("<strong>Dzinējs</strong><br />");
    expect(out).toContain("starp dzinēja eļļas maiņām");
    expect(out).toContain("ar treknu vārdu");
    expect(out).not.toMatch(/<(strong|b)>(dzinēja|treknu)/);
  });
});

describe("4-5) prompti", () => {
  it("eļļas prompts: neatkārto ražotāja intervālu, bez «kopš tās pagājuši N mēneši»", async () => {
    captured.length = 0;
    const sb = mergeSourceBlocksWithDefaults({
      auto_records: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: X3_NORMAL,
        oilIntervalChart: { rows: [], oemKm: 30_000, oemMonths: 24, highlightOverOem: true, useSavedRows: false },
      },
    } as never);
    await generateSourceCommentWithAi({
      sessionId: "test",
      blockKey: "auto_records",
      targetField: "oilChangeIntervalNotes",
      sourceBlocks: sb,
      isolateDealerComments: true,
      // Bez norādēm tekstu veido kods (29.12) - prompts ir tikai ar operatora norādēm.
      operatorNotes: "auto",
    });
    const user = captured[0]!.user;
    expect(user).toContain("NEATKĀRTO");
    expect(user).toContain("pagājuši N mēneši");
    expect(user).not.toContain("un cik mēneši pagājuši līdz šodienai");
  });
  it("dīlera komentāru prompts: pa mezgliem ar īsu virsrakstu, nevis viena blīva rindkopa", () => {
    expect(DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE).toContain("PA MEZGLIEM");
    expect(DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE).toContain("1-2 teikumi");
    expect(DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE).toContain("NEKAD viena blīva rindkopa");
  });
});
