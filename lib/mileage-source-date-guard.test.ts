import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { buildAiOrderContextText } from "@/lib/admin-ai-order-context";
import { fixMileageSourceDateMismatches, type MileageSourceReading } from "@/lib/mileage-source-date-guard";

/** Sintētisks auto: AutoDNA 23.07.2025 un carVertical 07.2025 - abi 163 442 km. */
function blocks() {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...b.csdd,
    makeModel: "BMW M340D",
    modelYear: "2020",
    firstRegistration: "10.03.2020",
    mileageHistory: [{ date: "15.03.2021", odometer: "40000", country: "Vācija" }],
  };
  b.autodna = { ...b.autodna, serviceHistory: [{ date: "23.07.2025", odometer: "163442", country: "Vācija" } as never] };
  b.carvertical = { ...b.carvertical, serviceHistory: [{ date: "01.07.2025", odometer: "163442", country: "Vācija" } as never] };
  return b;
}

const VIN = "WBA00000000SYN001";

describe("08.12 avots ↔ datums ↔ km (BMW M340d tips)", () => {
  it("faktu lapā jaunākais rādījums ar PAŠA avota datumu + vienāda km avotu datumi", () => {
    const facts = buildCanonicalFacts({ vin: VIN, sourceBlocks: blocks() });
    expect(facts.sheet).toMatch(/Jaunākais rādījums: 163 442 km \(apstiprināts: 23\.07\.2025, autoDNA\)/i);
    expect(facts.sheet).not.toMatch(/apstiprināts: 23\.07\.2025, carVertical/i);
    const line = facts.sheet.split("\n").find((l) => l.includes("vairākos avotos ar SAVIEM datumiem")) ?? "";
    expect(line).toContain("163 442 km");
    expect(line).toContain("AutoDNA 23.07.2025");
    expect(line).toMatch(/CarVertical 07\.2025/);
    expect(line).not.toContain("CSDD");
    expect(facts.mileageReadings).toContainEqual({ date: "01.07.2025", km: 163442, source: "CarVertical", datePrecision: "month" });
  });

  it("AI kontekstā katrai rindai savs avots un datums, hronoloģiski; carVertical kā 07.2025", () => {
    const ctx = buildAiOrderContextText({ sessionId: "syn", vin: VIN, sourceBlocks: blocks() } as never);
    const i = ctx.indexOf("Apvienotais nobraukums");
    const part = ctx.slice(i, i + 400);
    expect(part).toContain("07.2025\t163442\tVācija\tCarVertical");
    expect(part).toContain("23.07.2025\t163442\tVācija\tAutoDNA");
    expect(part).not.toContain("01.07.2025");
    expect(part.indexOf("CarVertical")).toBeLessThan(part.indexOf("AutoDNA"));
  });

  it("vienāds avots apvienotajā tabulas rindā: jaunākais saglabā savu avotu, ja AutoDNA ir sludinājums", () => {
    const b = blocks();
    b.autodna = {
      ...b.autodna,
      vehicleHistoryTimeline: [
        { date: "23.07.2025", country: "Vācija", description: "Pārdošanai piedāvātas automašīnas", odometer: "163442" } as never,
      ],
    };
    const facts = buildCanonicalFacts({ vin: VIN, sourceBlocks: b });
    expect(facts.sheet).toMatch(/Jaunākais rādījums: 163 442 km \(apstiprināts: 07\.2025, carVertical\)/i);
    // Sludinājums nav apstiprināts rādījums - «vienāds km» rindā neskaitās.
    expect(facts.sheet).not.toContain("vairākos avotos ar SAVIEM datumiem");
  });

  it("bez vienāda km dažādos avotos faktu lapa nemainās (nav papildu rindas)", () => {
    const b = blocks();
    b.carvertical = { ...b.carvertical, serviceHistory: [{ date: "01.07.2024", odometer: "120000", country: "Vācija" } as never] };
    expect(buildCanonicalFacts({ vin: VIN, sourceBlocks: b }).sheet).not.toContain("vairākos avotos ar SAVIEM datumiem");
  });
});

describe("fixMileageSourceDateMismatches", () => {
  const readings: MileageSourceReading[] = [
    { date: "15.03.2021", km: 40000, source: "CSDD" },
    { date: "23.07.2025", km: 163442, source: "AutoDNA" },
    { date: "01.07.2025", km: 163442, source: "CarVertical", datePrecision: "month" },
  ];

  it("carVertical + AutoDNA dienas datums -> carVertical mēnesis", () => {
    const text =
      "Jaunākie fiksētie rādījumi. carVertical jaunākais apstiprinātais rādījums fiksēts 2025. gada 23. jūlijā: 163 442 km. Iepriekš CSDD 15.03.2021 fiksēja 40 000 km.";
    const { text: out, fixes } = fixMileageSourceDateMismatches(text, readings);
    expect(out).toContain("carVertical jaunākais apstiprinātais rādījums fiksēts 2025. gada jūlijā: 163 442 km.");
    expect(out).not.toContain("23. jūlijā");
    expect(out).toContain("CSDD 15.03.2021 fiksēja 40 000 km");
    expect(fixes).toEqual([{ before: "2025. gada 23. jūlijā", after: "2025. gada jūlijā" }]);
  });

  it("ciparu formāts: carVertical 23.07.2025 -> 07.2025", () => {
    const { text } = fixMileageSourceDateMismatches("Pēc carVertical datiem 23.07.2025 bija 163 442 km.", readings);
    expect(text).toBe("Pēc carVertical datiem 07.2025 bija 163 442 km.");
  });

  it("pareizi pāri paliek neskarti (arī divi avoti vienā teikumā)", () => {
    const t =
      "AutoDNA 2025. gada 23. jūlijā fiksēja 163 442 km, carVertical 2025. gada jūlijā - 163 442 km. CSDD 15.03.2021: 40 000 km.";
    expect(fixMileageSourceDateMismatches(t, readings)).toEqual({ text: t, fixes: [] });
  });

  it("km un datums pieder tikai citam avotam -> nomaina avota nosaukumu", () => {
    const { text } = fixMileageSourceDateMismatches("CSDD 2021. gada 15. martā: 163 442 km?", [
      ...readings,
      { date: "15.03.2021", km: 163442, source: "AutoDNA" },
    ]);
    // CSDD šim km nav rindas; 15.03.2021 + 163 442 km ir tikai AutoDNA.
    expect(text).toBe("AutoDNA 2021. gada 15. martā: 163 442 km?");
  });

  it("neviennozīmīgs teikums (divi km) netiek labots", () => {
    const t = "carVertical 2025. gada 23. jūlijā rādīja 163 442 km, kas ir par 123 442 km vairāk nekā 2021. gadā.";
    expect(fixMileageSourceDateMismatches(t, readings).text).toBe(t);
  });

  it("dīlera nosaukumu neaizvieto, bet datumu labo", () => {
    const { text } = fixMileageSourceDateMismatches("Dīlera datos 2025. gada 2. augustā: 170 000 km.", [
      { date: "05.08.2025", km: 170000, source: "OFICIĀLĀ DĪLERA DATI" },
    ]);
    expect(text).toBe("Dīlera datos 2025. gada 5. augustā: 170 000 km.");
  });
});
