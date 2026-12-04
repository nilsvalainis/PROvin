import { describe, expect, it } from "vitest";

import {
  extractNlKentekenFromFinnikText,
  extractNlKentekenFromText,
  isDutchKentekenShape,
  nlKentekenFromIndicators,
  nlKentekenFromSourceBlocks,
} from "@/lib/vin-scan/nl-plate-extract";

describe("NL numura forma (sidecode)", () => {
  it("pieņem īstos NL rakstus ar un bez defisēm", () => {
    for (const p of ["GX-441-K", "gx441k", "TD-87-8B", "K-587-DT", "P793TZ", "12-ABC-3", "AB-12-34"]) {
      expect(isDutchKentekenShape(p)).toBe(true);
    }
  });

  it("noraida FI/LT rakstus, garus numurus un veidņu piemērus", () => {
    for (const p of ["XPS-379", "ABC123", "NP915", "GX441K9", "XX-123-X", "AB123C", ""]) {
      expect(isDutchKentekenShape(p)).toBe(false);
    }
  });
});

describe("NL numurs no teksta", () => {
  it("kenteken etiķete un NL numurs", () => {
    expect(extractNlKentekenFromText("Kenteken: GX-441-K\nMerk VOLKSWAGEN")).toEqual(["GX441K"]);
    expect(extractNlKentekenFromText("NL numurs: TD-87-8B")).toEqual(["TD878B"]);
    expect(extractNlKentekenFromText("NL reģ. nr. GX441K")).toEqual(["GX441K"]);
  });

  it("Nīderlande tajā pašā teikumā pirms numura zīmes", () => {
    expect(
      extractNlKentekenFromText(
        "Izsoles sludinājums (Nīderlande): Reģistrācijas valsts Nīderlande, numura zīme GX441K, nobraukums 56 886 km",
      ),
    ).toEqual(["GX441K"]);
    expect(extractNlKentekenFromText("Registered in the Netherlands, license plate GX-441-K.")).toEqual(["GX441K"]);
  });

  it("neņem CSDD «Valsts numura zīme» (LV), arī ja minēta Nīderlande", () => {
    expect(extractNlKentekenFromText("Imports no Nīderlandes, Valsts numura zīme ZZ9948.")).toEqual([]);
  });

  it("neņem numuru bez NL konteksta un nenorij nākamo vārdu", () => {
    expect(extractNlKentekenFromText("Valsts numura zīme ZZ9948.")).toEqual([]);
    expect(extractNlKentekenFromText("Nīderlande\nZagto automašīnu datubāze - Interpols\nIeraksti netika atrasti")).toEqual([]);
    expect(extractNlKentekenFromText("kenteken GX441Kabc")).toEqual([]);
  });

  it("Finnik blokā pietiek ar «Numurs:», bet veidnes piemēru neņem", () => {
    expect(extractNlKentekenFromFinnikText("Nīderlandes oficiālie reģistri\nNumurs: gx441k\nDegviela: elektrība")).toEqual([
      "GX441K",
    ]);
    expect(extractNlKentekenFromFinnikText("Numurs: XX-123-X\nEksports: 20.11.2025")).toEqual([]);
    // Ārpus Finnik bloka «Numurs:» bez NL konteksta neder.
    expect(extractNlKentekenFromText("Numurs: GX441K")).toEqual([]);
  });
});

describe("NL numurs no pasūtījuma blokiem un VIN SCAN rindām", () => {
  it("Finnik bloks ir pirmais, tad pārējie bloki", () => {
    expect(
      nlKentekenFromSourceBlocks({
        csdd: { rawUnprocessedData: "Valsts numura zīme ZZ9948." },
        finnik: { statusRecords: "Numurs: XX-123-X", aiContextRaw: "Numurs: gx441k\nTAXI: Jā" },
      }),
    ).toBe("GX441K");
    expect(
      nlKentekenFromSourceBlocks({
        auto_records: { rawUnprocessedData: "Izsole (Nīderlande): reģistrācijas valsts Nīderlande, numura zīme P793TZ" },
      }),
    ).toBe("P793TZ");
    expect(nlKentekenFromSourceBlocks({ csdd: { rawUnprocessedData: "Valsts numura zīme ZZ9948." } })).toBe("");
    expect(nlKentekenFromSourceBlocks(null)).toBe("");
  });

  it("ņem tikai atrastas (found) citu avotu rindas, ne pašu RDW", () => {
    expect(
      nlKentekenFromIndicators([
        { id: "rdw", status: "needs_input", summary: "Vajag NL numuru" },
        { id: "listing_history", status: "unknown", detail: "kenteken GX441K" },
        { id: "thecarapi_eu", status: "found", detail: "Openlane NL: kenteken TD-87-8B" },
      ]),
    ).toBe("TD878B");
    expect(nlKentekenFromIndicators([{ id: "csdd", status: "found", summary: "Valsts numura zīme ZZ9948" }])).toBe("");
  });
});
