import { describe, expect, it } from "vitest";
import { parseAutodnaMileagePaste } from "@/lib/autodna-mileage-paste-parse";

const PASTE = `
TRANSPORTLĪDZEKĻA VĒSTURE
01.03.2024
95 000 km
Valsts Vācija
01.11.2023
88 500 km
`;

describe("parseAutodnaMileagePaste", () => {
  it("izveido divas rindas jaunākā augšā", () => {
    const rows = parseAutodnaMileagePaste(PASTE);
    expect(rows.length).toBe(2);
    expect(rows[0]?.odometer).toBe("95000");
    expect(rows[0]?.date).toMatch(/01\.03\.2024/);
    expect(rows[1]?.odometer).toBe("88500");
  });

  it("MM.GGGG iegūst pirmo mēneša dienu", () => {
    const rows = parseAutodnaMileagePaste("06.2022\n12 000 km");
    expect(rows[0]?.date).toMatch(/01\.06\.2022/);
  });
});