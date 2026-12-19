import { describe, expect, it } from "vitest";
import { mergeOutvinServiceRows } from "@/lib/outvin-history-map";

describe("mergeOutvinServiceRows dublikāti", () => {
  it("tas pats datums + km ar un bez valsts ir viens ieraksts, valsts tiek papildināta", () => {
    const existing = [{ date: "03.2020", odometer: "45000", country: "" }];
    const imported = [
      { date: "03.2020", odometer: "45000", country: "Vācija" },
      { date: "03.2020", odometer: "45 000", country: "Vācija" },
      { date: "05.2021", odometer: "60000", country: "" },
    ];
    const out = mergeOutvinServiceRows([existing, imported]);
    expect(out).toHaveLength(2);
    expect(out.find((r) => r.odometer === "45000")?.country).toBe("Vācija");
  });
});
