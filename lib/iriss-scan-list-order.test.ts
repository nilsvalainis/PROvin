import { describe, expect, it } from "vitest";
import { compareIrissScanRowsByUpdatedDesc, orderIrissScanListRows } from "@/lib/iriss-scan-list-order";
import { emptyIrissScanRecord, type IrissScanRecord } from "@/lib/iriss-scan-types";

function scan(partial: Partial<IrissScanRecord> & Pick<IrissScanRecord, "id">): IrissScanRecord {
  const updatedAt = partial.updatedAt ?? "2024-06-01T00:00:00.000Z";
  const createdAt = partial.createdAt ?? updatedAt;
  return { ...emptyIrissScanRecord(partial.id, createdAt), ...partial, updatedAt, createdAt };
}

describe("iriss-scan-list-order", () => {
  it("PG-018: vienāds updatedAt - secība pēc id", () => {
    const t = "2024-08-01T12:00:00.000Z";
    expect(compareIrissScanRowsByUpdatedDesc(scan({ id: "scan_b", updatedAt: t }), scan({ id: "scan_a", updatedAt: t }))).toBeGreaterThan(
      0,
    );
    const ordered = orderIrissScanListRows(
      [scan({ id: "scan_b", updatedAt: t }), scan({ id: "scan_a", updatedAt: t })],
      null,
    );
    expect(ordered.map((r) => r.id)).toEqual(["scan_a", "scan_b"]);
  });
});