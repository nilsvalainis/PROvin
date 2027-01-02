import { describe, expect, it } from "vitest";
import { IrissKasTraucet, IrissNederReason, kasTrauceValue } from "@/components/admin/IrissKasTraucet";
import type { IrissKasTrauceResult } from "@/lib/iriss-kas-traucet";
import { renderText } from "@/lib/test-render";

const view = (over: Partial<IrissKasTrauceResult>): IrissKasTrauceResult => ({ now: 14, total: 28, days: 100, enough: true, rows: [], ...over });
const row = (v: IrissKasTrauceResult, loading = false) => renderText(<IrissKasTraucet view={v} loading={loading} onFix={() => undefined} />);

describe("Kas traucē josla", () => {
  it("rāda lielāko ieguvumu", () => {
    const rows = [{ id: "km" as const, label: "Nobraukums līdz 175 000 km", gain: 6, section: "auto" as const, field: "mileage" }];
    expect(row(view({ rows }))).toBe("Kas ierobežo atlasi līdz +6 auto");
  });
  it("ar par maz datu raksta to, nevis nulli", () => {
    expect(kasTrauceValue(view({ enough: false, total: 7 }), false)).toBe("Par maz auto");
  });
  it("kad neviena izmaiņa neko nedod, tā nav nulle", () => {
    expect(kasTrauceValue(view({}), false)).toBe("Viss kārtībā");
  });
  it("kamēr auto ielādējas, to atzīmē", () => {
    expect(kasTrauceValue(view({ total: 3 }), true)).toBe("Ielādē");
  });
  it("bez neviena auto joslas nav", () => {
    expect(row(view({ total: 0, now: 0 }))).toBe("");
  });
});

describe("Kāpēc neder", () => {
  it("piedāvā pieci iemeslus, atsaukšanu un izlaišanu", () => {
    const text = renderText(<IrissNederReason current={null} onPick={() => undefined} onUndo={() => undefined} onClose={() => undefined} />);
    expect(text).toBe("Kāpēc neder? Cena Nobraukums Bojājumi Aprīkojums Krāsa Atsaukt Izlaist");
  });
});
