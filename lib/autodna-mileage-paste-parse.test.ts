import { describe, expect, it } from "vitest";
import { parseAutodnaMileagePaste } from "@/lib/autodna-mileage-paste-parse";

const AUTODNA_SAMPLE = `
TRANSPORTLĪDZEKĻA VĒSTURE
WBYTEST0000000001
2023
15.03.2023
Odometra rādījums 50 137 km
Valsts Latvija
26.05.2022
Odometra rādījums 38 417 km
Valsts Vācija
06.2021
Odometra rādījums 30 588 km
Valsts Polija
Lapa 2
`;

describe("parseAutodnaMileagePaste", () => {
  it("parses dated blocks with km and LV country names", () => {
    const rows = parseAutodnaMileagePaste(AUTODNA_SAMPLE);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const latest = rows[0];
    expect(latest?.odometer).toBe("50137");
    expect(latest?.date).toBe("15.03.2023");
    expect(latest?.country).toBe("Latvija");
    expect(rows.some((r) => r.odometer === "38417" && r.country === "Vācija")).toBe(true);
  });

  it("normalizes month-only dates to 01.MM.YYYY", () => {
    const rows = parseAutodnaMileagePaste(AUTODNA_SAMPLE);
    const june2021 = rows.find((r) => r.odometer === "30588");
    expect(june2021?.date).toBe("01.06.2021");
  });

  it("returns empty array for unrelated text", () => {
    expect(parseAutodnaMileagePaste("nav nobraukuma")).toEqual([]);
    expect(parseAutodnaMileagePaste("")).toEqual([]);
  });
});