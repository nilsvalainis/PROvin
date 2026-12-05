import { describe, expect, it } from "vitest";
import {
  mergeForwardCompatOrderDraftDocument,
  pickForwardCompatOrderDraftExtras,
} from "@/lib/admin-order-draft-forward-compat";

describe("pickForwardCompatOrderDraftExtras", () => {
  it("atstāj tikai nezināmos top-level laukus", () => {
    const raw = {
      sessionId: "cs_test",
      updatedAt: "2026-01-01T00:00:00.000Z",
      orderEdits: { vin: "WDD0000000ZZ99999" },
      futureFieldV2: { flag: true },
      forwardCompatMarker: "keep",
    };
    expect(pickForwardCompatOrderDraftExtras(raw)).toEqual({
      futureFieldV2: { flag: true },
      forwardCompatMarker: "keep",
    });
  });

  it("merge: zināmie lauki no doc, nezinātie no raw", () => {
    const doc = {
      sessionId: "cs_test",
      updatedAt: "2026-01-02T00:00:00.000Z",
      orderEdits: { notes: "jauns" },
    };
    const merged = mergeForwardCompatOrderDraftDocument(doc, {
      sessionId: "cs_test",
      forwardCompatMarker: "keep",
      orderEdits: { vin: "vecs" },
    });
    expect(merged.forwardCompatMarker).toBe("keep");
    expect((merged.orderEdits as { notes?: string }).notes).toBe("jauns");
  });
});