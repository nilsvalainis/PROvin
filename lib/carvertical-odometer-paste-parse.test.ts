import { describe, expect, it } from "vitest";
import { parseCarverticalOdometerPaste } from "@/lib/carvertical-odometer-paste-parse";

describe("parseCarverticalOdometerPaste", () => {
  it("normalizē rindas no iekopēta žurnāla", () => {
    const raw = `
12.2021. 142 000 km
15.03.2020. 98 500 km
`;
    const rows = parseCarverticalOdometerPaste(raw);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]?.odometer).toMatch(/^\d+$/);
    expect(rows[0]?.date).toMatch(/\d{2}\.\d{2}\.\d{4}/);
  });
});