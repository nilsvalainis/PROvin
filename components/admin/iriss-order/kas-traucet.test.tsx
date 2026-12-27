import { describe, expect, it } from "vitest";
import { KasTraucet } from "@/components/admin/iriss-order/KasTraucet";
import type { IrissKasTrauceResult } from "@/lib/iriss-kas-traucet";
import { renderText } from "@/lib/test-render";

const view = (over: Partial<IrissKasTrauceResult>): IrissKasTrauceResult => ({ now: 14, total: 28, days: 100, enough: true, rows: [], ...over });
const row = (v: IrissKasTrauceResult, loading = false) => renderText(<KasTraucet view={v} loading={loading} onOpen={() => undefined} />);

describe("Kas traucē rinda", () => {
  it("rāda lielāko ieguvumu", () => {
    const rows = [{ id: "km" as const, label: "Nobraukums līdz 175 000 km", gain: 6, section: "auto" as const, field: "mileage" }];
    expect(row(view({ rows }))).toBe("Kas traucē +6");
  });
  it("ar par maz datu raksta to, nevis nulli", () => {
    expect(row(view({ enough: false, total: 7 }))).toBe("Kas traucē Par maz datu");
  });
  it("kad neviena izmaiņa neko nedod, tā nav nulle", () => {
    expect(row(view({}))).toBe("Kas traucē Nekas");
  });
  it("kamēr auto ielādējas, to atzīmē", () => {
    expect(row(view({ total: 3 }), true)).toBe("Kas traucē Ielādē");
  });
  it("bez neviena auto rindas nav", () => {
    expect(row(view({ total: 0, now: 0 }))).toBe("");
  });
});
