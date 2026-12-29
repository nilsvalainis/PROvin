import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { LTAB_COMMENT_NO_OCTA_CLAIM } from "@/lib/admin-ltab-comment-presets";
import { csddWithParsedRaw, ltabAutoTemplateAsEmpty, orderEditsFromQuickEval, quickEvalNoteText, quickEvalVehicleConflict } from "@/lib/quick-eval-transfer";
import { ECSDD_RAW_LV_ABROAD } from "@/lib/vin-scan/__fixtures__/ecsdd-smartid-2026-11-26";

const VIN = "WVWZZZ1KZAW000001";
const URL_A = "https://www.ss.lv/msg/lv/transport/cars/a/b/paraugs.html";
const blocks = () => mergeSourceBlocksWithDefaults(null);
const doc = (over: { vin?: string; regnr?: string; manual?: Array<{ id: string; title: string; text: string; checked: boolean }> } = {}) => {
  const b = blocks();
  b.csdd = { ...b.csdd, registrationNumber: over.regnr ?? "" };
  return { vin: over.vin ?? VIN, sourceBlocks: b, summary: { signals: { manual: over.manual ?? [], overrides: {} } } } as never;
};

describe("orderEditsFromQuickEval", () => {
  it("tukšos laukus aizpilda: sludinājuma saite, VIN, numurs", () => {
    const r = orderEditsFromQuickEval({ prev: {}, paid: {}, peek: { listingUrl: URL_A, vin: VIN }, doc: doc({ regnr: "ab-1234" }) });
    expect(r).toMatchObject({ listingUrl: URL_A, vin: VIN, licensePlate: "AB1234" });
  });
  it("jau aizpildītu lauku nepārraksta (arī to, ko klients ievadīja pasūtot)", () => {
    const r = orderEditsFromQuickEval({
      prev: { listingUrl: "https://example.test/mans" },
      paid: { vin: "TMBZZZ1Z0A0000001", licensePlate: "CD5678" },
      peek: { listingUrl: URL_A, vin: VIN },
      doc: doc({ regnr: "AB1234" }),
    });
    expect(r).toEqual({});
  });
  it("Nila ar roku pievienotie signāli kļūst par iekšējo piezīmi, esošo piezīmi neaiztiek", () => {
    const d = doc({ manual: [{ id: "m1", title: "Pārdevējs", text: "tirgotājs", checked: true }, { id: "m2", title: "Nav", text: "x", checked: false }] });
    expect(quickEvalNoteText(d)).toBe("Ātrais vērtējums: Pārdevējs: tirgotājs");
    const r = orderEditsFromQuickEval({ prev: {}, paid: {}, peek: { listingUrl: "", vin: "" }, doc: d, nowIso: "2026-12-30T10:00:00Z" });
    expect(r.adminNote).toMatchObject({ color: "yellow", resolved: false });
    const keep = orderEditsFromQuickEval({ prev: { adminNote: { text: "mana", color: "red", resolved: false, updatedAt: "2026-12-01T00:00:00Z" } }, paid: {}, peek: { listingUrl: "", vin: "" }, doc: d });
    expect(keep.adminNote).toBeUndefined();
  });
});

describe("quickEvalVehicleConflict", () => {
  it("cits VIN = konflikts; sakrīt vai nav zināms = nav", () => {
    expect(quickEvalVehicleConflict(["TMBZZZ1Z0A0000001"], { vin: VIN, doc: null })).toBe(true);
    expect(quickEvalVehicleConflict([VIN.toLowerCase()], { vin: VIN, doc: null })).toBe(false);
    expect(quickEvalVehicleConflict([], { vin: VIN, doc: null })).toBe(false);
    expect(quickEvalVehicleConflict(["TMBZZZ1Z0A0000001"], { vin: "", doc: null })).toBe(false);
  });
});

describe("csddWithParsedRaw un LTAB šablons", () => {
  it("tikai RAW e.csdd tekstu parsē laukos; jau parsētu neaiztiek", () => {
    const b = blocks();
    b.csdd = { ...b.csdd, rawUnprocessedData: ECSDD_RAW_LV_ABROAD };
    const parsed = csddWithParsedRaw(b.csdd);
    expect((parsed.mileageHistory ?? []).length).toBeGreaterThan(1);
    expect(csddWithParsedRaw(parsed)).toBe(parsed);
  });
  it("automātikas «nav atlīdzību» šablons nav rokas teksts, rokas teksts paliek", () => {
    const b = blocks();
    b.ltab = { ...b.ltab, comments: LTAB_COMMENT_NO_OCTA_CLAIM };
    expect(ltabAutoTemplateAsEmpty(b).ltab.comments).toBe("");
    b.ltab = { ...b.ltab, comments: "Nils rakstīja pats" };
    expect(ltabAutoTemplateAsEmpty(b)).toBe(b);
  });
});

describe("e.csdd nobraukums vērtējuma grafikā", () => {
  it("tikai RAW saglabāts nobraukums pēc parsēšanas nonāk punktos", async () => {
    const { buildQuickEvalMileagePoints } = await import("@/lib/quick-eval-summary");
    const { quickEvalMileageReadings } = await import("@/lib/quick-eval-v4");
    const b = blocks();
    b.csdd = { ...b.csdd, rawUnprocessedData: ECSDD_RAW_LV_ABROAD };
    const raw = buildQuickEvalMileagePoints(quickEvalMileageReadings([], b.csdd.mileageHistory ?? []));
    const parsed = buildQuickEvalMileagePoints(quickEvalMileageReadings([], csddWithParsedRaw(b.csdd).mileageHistory ?? []));
    expect(raw).toHaveLength(0);
    expect(parsed.length).toBeGreaterThan(1);
  });
});
