import { describe, expect, it } from "vitest";
import { explicitClearedFieldsFromWorkspaceBody } from "@/lib/admin-order-draft-explicit-clear";
import { coalesceOrderWorkspacePersistBody, normalizeOrderWorkspacePersistBody } from "@/lib/admin-order-workspace-persist";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";

function body(x: Record<string, unknown>) {
  return normalizeOrderWorkspacePersistBody({
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
    ...x,
  } as never);
}

describe("workspace PATCH: tukša virkne notīra lauku (09.12)", () => {
  it('API pieprasījums bez revīzijas: "" -> marķieris, izlaists lauks -> nē', () => {
    const c = explicitClearedFieldsFromWorkspaceBody({ tehniskoRiskuAnalize: "", apskatesPlāns: "  " }, false, 9);
    expect(c).toEqual({ tehniskoRiskuAnalize: 9, apskatesPlāns: 9 });
    expect(explicitClearedFieldsFromWorkspaceBody({ iriss: "<p>x</p>" }, false, 9)).toEqual({});
  });
  it("izlaists lauks nenotīra (marķiera nav)", () => {
    expect(explicitClearedFieldsFromWorkspaceBody({}, false, 9)).toEqual({});
  });
  it("UI autosave (ar revīziju): bez jauniem marķieriem, esošie paliek", () => {
    expect(explicitClearedFieldsFromWorkspaceBody({ iriss: "", clearedFields: { iriss: 3 } }, true, 9)).toEqual({ iriss: 3 });
    expect(explicitClearedFieldsFromWorkspaceBody({ iriss: "" }, true, 9)).toEqual({});
  });
  it("sapludināšana: ar marķieri vecā vērtība pazūd, bez - paliek", () => {
    const base = body({ tehniskoRiskuAnalize: "<p>Vecs</p>", apskatesPlāns: "<p>Plāns</p>" });
    const cleared = body({ clearedFields: { tehniskoRiskuAnalize: 9, apskatesPlāns: 9 } });
    const m = coalesceOrderWorkspacePersistBody(cleared, base);
    expect(m.tehniskoRiskuAnalize).toBe("");
    expect(m.apskatesPlāns).toBe("");
    const m2 = coalesceOrderWorkspacePersistBody(body({}), base);
    expect(m2.tehniskoRiskuAnalize).toBe("<p>Vecs</p>");
  });
});
