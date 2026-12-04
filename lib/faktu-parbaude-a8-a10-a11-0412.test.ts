import { describe, expect, it } from "vitest";

import { emptyCsddFields, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { analyzeWinterSaltRust } from "@/lib/admin-ai-winter-salt-rust";
import { buildCanonicalFacts, buildCanonicalFactsSheet } from "@/lib/canonical-facts-sheet";
import { collectCanonicalEquipmentFacts, formatCanonicalEquipmentFactLines } from "@/lib/canonical-equipment-facts";
import {
  extractOdometerReadingKms,
  isComputedDistanceKmContext,
  isDerivedKmDifference,
} from "@/lib/comment-contradiction-check";
import {
  FLASH_MAX_FINAL_REVIEW_SYSTEM,
  findingIntroducesNewFacts,
  parseFlashMaxReviewResponse,
  type FlashMaxReviewField,
} from "@/lib/flash-max-final-review";

const NOW = Date.parse("2026-12-04T00:00:00Z");

function blocks(patch: Record<string, unknown>) {
  return mergeSourceBlocksWithDefaults(patch as unknown);
}

/* ---------------- A11: valstis tikai no datiem ---------------- */

describe("A11: «Kur avots dabūja Somiju?!»", () => {
  it("finnik.nl ir Nīderlandes reģistrs - tā dati NEpierāda Somiju", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "VOLKSWAGEN TIGUAN";
    csdd.firstRegistration = "2016-03-12";
    csdd.ownerRegistrationEvents = [{ date: "2023-04-01", label: "Reģistrācija" }];
    const sb = blocks({
      finnik: {
        mileage: [{ date: "31.10.2022", odometer: "120 000", country: "Nīderlande", origin: "" }],
        statusRecords: "APK derīga līdz: 31.10.2023",
      },
    });
    const c = analyzeWinterSaltRust({ csdd, sourceBlocks: sb, nowMs: NOW });
    expect(c.evidencedCountries).not.toContain("Somija");
  });

  it("Traficom bloks tikai ar ielases piezīmi («nav reģistrā») nav Somijas pierādījums; ar rādījumu - ir", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "VOLKSWAGEN TIGUAN";
    csdd.firstRegistration = "2016-03-12";
    const noteOnly = blocks({ traficom_fi: { autoNotes: "Traficom: VIN Somijas reģistrā nav atrasts", rawUnprocessedData: "Not found" } });
    expect(analyzeWinterSaltRust({ csdd, sourceBlocks: noteOnly, nowMs: NOW }).evidencedCountries).not.toContain("Somija");
    const withRow = blocks({ traficom_fi: { mileage: [{ date: "21.07.2021", odometer: "90 000", country: "Somija", origin: "" }] } });
    expect(analyzeWinterSaltRust({ csdd, sourceBlocks: withRow, nowMs: NOW }).evidencedCountries).toContain("Somija");
  });

  const fields: FlashMaxReviewField[] = [
    { id: "inspection", label: "2. Ieteikumi klātienes apskatei", text: "Ekspluatācija Latvijā un Somijā palielina rūsas risku." },
  ];

  it("noslēguma pārbaude: labojums ar valsti, kuras nav faktos / avotos (tikai laukā vai ar noliegumu), tiek izmests", () => {
    const raw = JSON.stringify({
      findings: [
        {
          field: "inspection",
          kind: "nepamatots",
          reason: "Ekspluatācija Latvijā vai Somijā datos nav fiksēta.",
          find: "Ekspluatācija Latvijā un Somijā palielina rūsas risku.",
          replace: "Ekspluatācija ziemas sāls apstākļos (Latvija, Somija) palielina rūsas risku.",
        },
      ],
    });
    const evidence = "Valstis, kurās auto fiksēts datos: Latvija\n### Traficom\nVIN Somijas reģistrā nav atrasts";
    expect(parseFlashMaxReviewResponse(raw, fields, { evidenceText: evidence })).toEqual([]);
  });

  it("labojums, kas valsti izņem, paliek; valsts no faktu lapas der", () => {
    const drop = JSON.stringify({
      findings: [
        {
          field: "inspection",
          kind: "nepamatots",
          reason: "Somija datos nav fiksēta.",
          find: "Ekspluatācija Latvijā un Somijā palielina rūsas risku.",
          replace: "Ekspluatācija Latvijā palielina rūsas risku.",
        },
      ],
    });
    expect(parseFlashMaxReviewResponse(drop, fields, { evidenceText: "Valstis, kurās auto fiksēts datos: Latvija" })).toHaveLength(1);
    expect(
      findingIntroducesNewFacts(
        { find: "Ekspluatācija Latvijā.", replace: "Ekspluatācija Latvijā un Somijā." },
        "Valstis, kurās auto fiksēts datos: Latvija, Somija",
        { strict: true },
      ),
    ).toBe(false);
  });

  it("faktu labojums neņem skaitļus no citu aģentu laukiem; valodas labojums drīkst", () => {
    const other: FlashMaxReviewField = { id: "summary", label: "Kopsavilkums", text: "Nobraukums 182 000 km." };
    const raw = (kind: string) =>
      JSON.stringify({
        findings: [{ field: "inspection", kind, reason: "x", find: "palielina rūsas risku", replace: "palielina rūsas risku pie 182 000 km" }],
      });
    expect(parseFlashMaxReviewResponse(raw("nepamatots"), [...fields, other], { evidenceText: "Latvija" })).toEqual([]);
    expect(parseFlashMaxReviewResponse(raw("valoda"), [...fields, other], { evidenceText: "Latvija" })).toHaveLength(1);
  });

  it("prompts: valstis tikai no faktiem / avotiem, citu aģentu teksti nav avots labojumam", () => {
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toMatch(/COUNTRIES \(04\.12\)/);
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toMatch(/Text written by other agents .* is NOT a source for a fix/);
  });

  it("faktu lapā: valstis no strukturētiem datiem (CSDD rindas, reģistri), ne no tekstiem", () => {
    const sb = blocks({
      csdd: {
        makeModel: "AUDI Q7",
        firstRegistration: "12.03.2016",
        mileageHistory: [{ date: "10.05.2023", odometer: "185 000", country: "Latvija" }],
        comments: "Pārdevējs saka, ka auto bijis Somijā.",
      },
    });
    const sheet = buildCanonicalFactsSheet({ sourceBlocks: sb });
    const line = sheet.split("\n").find((l) => l.startsWith("Valstis, kurās auto fiksēts datos:")) ?? "";
    expect(line).toMatch(/Latvija/);
    expect(line).not.toMatch(/Somij/);
  });
});

/* ---------------- A10: aprēķināti nobraukumi ---------------- */

describe("A10: aprēķinātu nobraukumu nesalīdzina ar rādījumiem", () => {
  const ctx = (text: string, needle: string) => isComputedDistanceKmContext(text, text.indexOf(needle), needle.length);

  it("posma / perioda / zīmes / «par» formas ir aprēķins", () => {
    expect(ctx("Latvijā nobraukti aptuveni 15 730 km.", "15 730 km")).toBe(true);
    expect(ctx("Šajā posmā - 15 730 km.", "15 730 km")).toBe(true);
    expect(ctx("Periodā starp abām apskatēm ~15 730 km.", "15 730 km")).toBe(true);
    expect(ctx("Četros gados 15 730 km.", "15 730 km")).toBe(true);
    expect(ctx("Rādījums pieauga (+15 730 km).", "15 730 km")).toBe(true);
    expect(ctx("Rādījumi atšķiras par 15 730 km.", "15 730 km")).toBe(true);
  });

  it("īsts rādījums paliek rādījums", () => {
    expect(extractOdometerReadingKms("Pēdējais rādījums 10.05.2023 bija 185 000 km.")).toEqual([185000]);
    expect(extractOdometerReadingKms("Šajā posmā rādījums bija 185 000 km.")).toEqual([185000]);
  });

  it("starpība starp diviem rādījumiem (teikumā, pēc datumiem, blakus rādījumi) ir pamatota", () => {
    const readings = [
      { date: "12.05.2019", km: 88000 },
      { date: "03.03.2023", km: 103730 },
      { date: "10.05.2024", km: 120000 },
    ];
    expect(isDerivedKmDifference(15730, "No 88 000 km līdz 103 730 km auto nobrauca 15 730 km.", [], null)).toBe(true);
    expect(isDerivedKmDifference(15730, "Starp 12.05.2019 un 03.03.2023 - 15 730 km.", readings, 120000)).toBe(true);
    expect(isDerivedKmDifference(16270, "Pēdējā gadā 16 270 km.", readings, 120000)).toBe(true);
    expect(isDerivedKmDifference(55555, "Nobraukums 55 555 km.", readings, 120000)).toBe(false);
  });

  it("faktu pārbaude: «nobraukti aptuveni 15 730 km» nedod «neatbilst nevienam avota rādījumam»", async () => {
    const { checkCommentContradictions } = await import("@/lib/comment-contradiction-check");
    const sb = blocks({
      csdd: {
        makeModel: "AUDI Q7",
        mileageHistory: [
          { date: "12.05.2019", odometer: "88 000", country: "Latvija" },
          { date: "03.03.2023", odometer: "103 730", country: "Latvija" },
          { date: "10.05.2024", odometer: "160 000", country: "Latvija" },
        ],
      },
    });
    const facts = buildCanonicalFacts({ sourceBlocks: sb });
    const texts = [
      "No 2019. līdz 2023. gadam Latvijā nobraukti aptuveni 15 730 km.",
      "Šajā posmā auto nobraukums pieauga, kopā 56 270 km starp 2023. un 2024. gada rādījumiem.",
      "Periodā starp abām apskatēm 56 270 km.",
    ];
    for (const text of texts) {
      const flags = checkCommentContradictions({ text, facts, sourceBlocks: sb });
      expect(flags.filter((f: { id: string }) => f.id === "km_mismatch"), text).toEqual([]);
    }
  });
});

/* ---------------- A8: aprīkojums faktu lapā ---------------- */

describe("A8: aprīkojums no visiem avotiem kanoniskajā faktu lapā", () => {
  const sb = blocks({
    csdd: { makeModel: "VOLKSWAGEN TOUAREG" },
    auto_records: {
      outvinReport: {
        equipment: [
          { code: "3FU", description: "Electric glass sunroof, tilting and sliding" },
          { code: "1D0", description: "Without trailer hitch" },
          { code: "7X2", description: "Park Distance Control" },
          { code: "0K5", description: "Key plate" },
        ],
      },
    },
    listing_analysis: { listingPasteRaw: "Aprīkojums: navigācija, apsildāmi sēdekļi, elektriska stikla lūka." },
  });

  it("dīlera komplektācija bez «Without» un tehniskajām rindām; sludinājuma pazīmes ar avotu", () => {
    const eq = collectCanonicalEquipmentFacts(sb);
    expect(eq.dealerItems.join(" ")).toMatch(/sunroof/i);
    expect(eq.dealerItems.join(" ")).not.toMatch(/Without|trailer/i);
    const roof = eq.features.find((f) => f.label === "jumta / panorāmas lūka");
    expect(roof?.sources).toEqual(expect.arrayContaining(["dīlera komplektācija", "sludinājums"]));
    expect(eq.features.map((f) => f.label)).toEqual(expect.arrayContaining(["navigācija", "apsildāmi sēdekļi", "parkošanās sensori"]));
    expect(eq.features.map((f) => f.label)).not.toContain("piekabes āķis");
  });

  it("faktu lapā ir aprīkojuma bloks (ārpus 4000 zīmju budžeta) un aizpildītie komentāri", () => {
    const withComment = blocks({
      ...JSON.parse(JSON.stringify(sb)),
      listing_analysis: { ...sb.listing_analysis, photoAnalysis: "<p>Fotogrāfijās redzams Head-Up displejs.</p>" },
    });
    const sheet = buildCanonicalFactsSheet({
      sourceBlocks: withComment,
      // Pārbaudāmais lauks pats sevi nepamato.
      inspectionPlan: "<p>Pārbaudiet, vai darbojas masāžas sēdekļi.</p>",
    });
    expect(sheet).toMatch(/Aprīkojums datos \(visi avoti/);
    expect(sheet).toMatch(/jumta \/ panorāmas lūka \(dīlera komplektācija, sludinājums\)/);
    expect(sheet).toMatch(/Head-Up displejs \(komentārs «Fotogrāfiju analīze»\)/);
    expect(sheet).not.toMatch(/masāžas/);
    expect(sheet).toMatch(/=== BEIGAS/);
  });

  it("bez aprīkojuma datiem bloka nav", () => {
    expect(formatCanonicalEquipmentFactLines(collectCanonicalEquipmentFacts(blocks({})))).toEqual([]);
    expect(buildCanonicalFactsSheet({ sourceBlocks: blocks({}) })).not.toMatch(/Aprīkojums datos/);
  });
});

describe("A11: faktu pārbaudes «Labot» ar AI neienes jaunas valstis", () => {
  it("labojums ar valsti, kuras nav ne faktu lapā, ne laukā, tiek izmests", async () => {
    const { parseFactCheckAiFixResponse, factCheckAiFixField } = await import("@/lib/fact-check-ai-fix");
    const field = factCheckAiFixField("Lauks", "Auto ekspluatēts Latvijā.");
    const raw = JSON.stringify({
      findings: [{ field: "field", kind: "fakts", reason: "x", find: "Auto ekspluatēts Latvijā.", replace: "Auto ekspluatēts Latvijā un Somijā." }],
    });
    expect(parseFactCheckAiFixResponse(raw, field, "Valstis, kurās auto fiksēts datos: Latvija")).toEqual([]);
    expect(parseFactCheckAiFixResponse(raw, field, "Valstis, kurās auto fiksēts datos: Latvija, Somija")).toHaveLength(1);
  });
});
