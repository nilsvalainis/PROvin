import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import {
  checkCommentContradictions,
  extractKmLikeNumbers,
  extractOdometerReadingKms,
} from "@/lib/comment-contradiction-check";

function mileageFacts() {
  const blocks = createDefaultSourceBlocks();
  blocks.csdd = {
    ...blocks.csdd,
    makeModel: "Audi A4",
    firstRegistration: "01.03.2015",
    mileageHistory: [
      { date: "01.01.2019", odometer: "210000", country: "Latvija" },
      { date: "01.08.2019", odometer: "215000", country: "Latvija" },
    ],
  };
  return buildCanonicalFacts({ sourceBlocks: blocks, notes: "" });
}

describe("comment-contradiction km non-null drošība", () => {
  it("extractKmLikeNumbers un extractOdometerReadingKms: parasts teksts", () => {
    expect(extractKmLikeNumbers("Nobraukums 179 862 km.")).toEqual([179862]);
    expect(extractOdometerReadingKms("Serviss pie 215 000 km.")).toEqual([215000]);
    expect(extractKmLikeNumbers("")).toEqual([]);
    expect(extractOdometerReadingKms("")).toEqual([]);
  });

  it("checkCommentContradictions: tukšs teikumu saraksts rollback_omitted nemest TypeError", () => {
    const facts = mileageFacts();
    facts.maxRollbackDropKm = 5000;
    expect(() =>
      checkCommentContradictions({
        text: "",
        field: "mileage",
        facts,
      }),
    ).not.toThrow();
  });

  it("CSDD fokuss: ārvalstu km karodziņš ar vienu teikumu", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      makeModel: "Audi A4",
      mileageHistory: [
        { date: "01.01.2019", odometer: "210000", country: "Latvija" },
        { date: "01.08.2019", odometer: "215000", country: "Latvija" },
      ],
    };
    const facts = buildCanonicalFacts({ sourceBlocks: blocks, notes: "" });
    const flags = checkCommentContradictions({
      text: "Aktuālais nobraukums 180 000 km.",
      field: "csdd",
      facts,
      focusSourceLabel: "csdd",
      sourceBlocks: blocks,
    });
    expect(flags.some((f) => f.kind === "csdd_foreign_mileage")).toBe(true);
    expect(flags.find((f) => f.kind === "csdd_foreign_mileage")?.sentence.length).toBeGreaterThan(0);
  });
});