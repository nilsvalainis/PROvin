import { describe, expect, it } from "vitest";

import { normalizeEnglishLitreDecimals } from "@/lib/client-report-en-decimal";

describe("normalizeEnglishLitreDecimals (18.12 Urus EN PDF)", () => {
  it("tilpums ar komatu -> punkts", () => {
    expect(normalizeEnglishLitreDecimals("engine 4,0 l, 799 hp")).toBe("engine 4.0 l, 799 hp");
    expect(normalizeEnglishLitreDecimals("(grey, 2026, 4,0 l hybrid)")).toBe("(grey, 2026, 4.0 l hybrid)");
    expect(normalizeEnglishLitreDecimals("a 2,0L diesel")).toBe("a 2.0L diesel");
    expect(normalizeEnglishLitreDecimals("3,0 litre V6")).toBe("3.0 litre V6");
  });

  it("citus skaitļus neaiztiek", () => {
    expect(normalizeEnglishLitreDecimals("Price €330,000, 3 000 km, 16,5 l/100km")).toBe("Price €330,000, 3 000 km, 16.5 l/100km");
    expect(normalizeEnglishLitreDecimals("2026, 4 l")).toBe("2026, 4 l");
    expect(normalizeEnglishLitreDecimals("rate 429,00 €")).toBe("rate 429,00 €");
    expect(normalizeEnglishLitreDecimals("4,0 lines")).toBe("4,0 lines");
  });
});

describe("EN decimālpunkts - papildu gadījumi (18.12)", () => {
  it("kW/kWh un &nbsp; pirms vienības", () => {
    expect(normalizeEnglishLitreDecimals("11,5 kW")).toBe("11.5 kW");
    expect(normalizeEnglishLitreDecimals("1,5 kWh")).toBe("1.5 kWh");
    expect(normalizeEnglishLitreDecimals("<td>4,0&nbsp;l</td>")).toBe("<td>4.0&nbsp;l</td>");
  });
  it("cenas, intervāli un datumi nemainās", () => {
    const s = "20 000 - 22 500 €, 12,03.2026, VIN WVWZZZ1,0, 3,99 €";
    expect(normalizeEnglishLitreDecimals(s)).toBe(s);
  });
});
