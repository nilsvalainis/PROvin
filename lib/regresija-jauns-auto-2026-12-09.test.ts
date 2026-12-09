/**
 * 09.12 regresija (jauns 2026 auto, PDF LV/RU): visi odometra rādījumi < 100 km, auto noņemts no uzskaites
 * (eksports), dīlera PDI ieraksts, CSDD TA novērtējums «**», dīlera dzinējs tikai cm³. Testos tikai izdomāti dati.
 */
import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { resolvePdfLatestOdometerReading } from "@/lib/pdf-report-summary";

describe("1) jauna auto odometra kartīte (rādījumi < 100 km)", () => {
  it("kartītē jaunākais rādījums 15 km, nevis «Nav datu»", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      mileageHistory: [
        { date: "12.05.2026", odometer: "8", country: "Vācija" },
        { date: "18.06.2026", odometer: "15", country: "Latvija" },
      ],
    };
    const latest = resolvePdfLatestOdometerReading({ csddForm: blocks.csdd });
    expect(latest).not.toBeNull();
    expect(latest?.odometer).toMatch(/^15\s?km$/);
    expect(latest?.date).toBe("18.06.2026");
    expect(buildCanonicalFacts({ sourceBlocks: blocks }).latestKm).toBe(15);
  });

  it("ja ir rādījums ≥ 100 km, mazais piegādes rādījums to nepārspēj", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      mileageHistory: [
        { date: "10.07.2025", odometer: "181500", country: "Latvija" },
        { date: "11.07.2025", odometer: "15", country: "Latvija" },
      ],
    };
    const latest = resolvePdfLatestOdometerReading({ csddForm: blocks.csdd });
    expect(latest?.odometer).toMatch(/181\s?500/);
  });
});
