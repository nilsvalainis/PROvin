import { describe, expect, it } from "vitest";
import { irissPasutijumsToListRow } from "@/lib/iriss-pasutijumi-list-row";
import { sortIrissPasutijumiListRows } from "@/lib/iriss-pasutijumi-list-sort";
import { emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

function row(partial: Partial<IrissPasutijumsRecord> & Pick<IrissPasutijumsRecord, "id">) {
  const createdAt = partial.createdAt ?? "2024-01-01T00:00:00.000Z";
  return irissPasutijumsToListRow({ ...emptyIrissPasutijums(partial.id, createdAt), ...partial, createdAt });
}

describe("iriss-pasutijumi-list-sort", () => {
  it("PG-009: vienāds createdAt - secība pēc id", () => {
    const iso = "2025-03-01T10:00:00.000Z";
    const sorted = sortIrissPasutijumiListRows(
      [row({ id: "ord_b", createdAt: iso }), row({ id: "ord_a", createdAt: iso })],
      "created_desc",
    );
    expect(sorted.map((r) => r.id)).toEqual(["ord_a", "ord_b"]);
  });

  it("PG-010: vienāds budžets - pēc markas, tad id", () => {
    const sorted = sortIrissPasutijumiListRows(
      [
        row({ id: "ord_z", totalBudget: "10000", brandModel: "Zotye" }),
        row({ id: "ord_a", totalBudget: "10000", brandModel: "Audi" }),
      ],
      "budget_asc",
    );
    expect(sorted.map((r) => r.id)).toEqual(["ord_a", "ord_z"]);
  });
});