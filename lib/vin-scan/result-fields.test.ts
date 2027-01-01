import { describe, expect, it } from "vitest";

import { buildVinScanResultCard } from "@/lib/vin-scan/result-fields";

describe("buildVinScanResultCard", () => {
  it("veido kartīti no markas un nobraukuma", () => {
    const card = buildVinScanResultCard({
      id: "tjekbil",
      label: "tjekbil.dk",
      status: "found",
      vehicle: { make: "VOLKSWAGEN", model: "SHARAN", year: "2013" },
      mileage: [{ date: "2026-09-15", odometer: "198 579 km", source: "esyn.dk" }],
    });
    expect(card?.vehicle).toEqual({ make: "VOLKSWAGEN", model: "SHARAN", year: "2013" });
    expect(card?.mileage[0]?.odometer).toBe("198 579 km");
    expect(card?.origin).toBe("");
  });

  it("WMI dekodējums: valsts ir «Ražots», ne reģistrācijas valsts (26.11)", () => {
    const card = buildVinScanResultCard({
      id: "vin_decode",
      label: "WMI",
      status: "found",
      vehicle: { make: "Volvo", model: "", year: "2011" },
      flags: { manufactureCountry: "SE" },
    });
    expect(card?.origin).toBe("");
    expect(card?.made).toBe("Zviedrija");
    expect(card?.vehicle?.make).toBe("Volvo");
  });

  it("vecs WMI momentuzņēmums ar registrationCountry arī ir tikai «Ražots»", () => {
    const card = buildVinScanResultCard({
      id: "vin_decode",
      label: "WMI",
      status: "found",
      vehicle: { make: "PEUGEOT", model: "", year: "2017" },
      flags: { registrationCountry: "FR" },
    });
    expect(card?.origin).toBe("");
    expect(card?.made).toBe("Francija");
  });

  it("reģistra rindas valsts paliek «Valsts», ne «Ražots»", () => {
    const card = buildVinScanResultCard({
      id: "carinfo",
      label: "car.info",
      status: "found",
      vehicle: { make: "Volvo", model: "XC60", year: "2018" },
      flags: { registrationCountry: "SE" },
    });
    expect(card?.origin).toBe("Zviedrija");
    expect(card?.made).toBe("");
  });

  it("parsē apskates no detail, ja masīva nav", () => {
    const card = buildVinScanResultCard({
      id: "esyn",
      label: "esyn.dk",
      status: "found",
      detail: "2026-09-15, izturēta, 198 579 km\n2026-01-28, izturēta, 188 528 km",
    });
    expect(card?.inspections).toHaveLength(2);
    expect(card?.inspections[0]).toMatchObject({ date: "2026-09-15", result: "izturēta", odometer: "198 579 km" });
  });

  it("tukšs avots bez kartītes", () => {
    expect(
      buildVinScanResultCard({
        id: "bidfax",
        label: "BidFax",
        status: "none",
        summary: "Nav",
      }),
    ).toBeNull();
  });

  it("Nav statuss ar tukšu marku nav kartīte", () => {
    expect(
      buildVinScanResultCard({
        id: "nicb",
        label: "NICB VINCheck",
        status: "none",
        vehicle: { make: "VOLKSWAGEN", model: "", year: "1984" },
      }),
    ).toBeNull();
  });

  it("Traficom Somijas saite ir kartīte arī bez markas", () => {
    const yes = buildVinScanResultCard({
      id: "traficom",
      label: "Traficom",
      status: "unknown",
      flags: { finlandLinked: true, finlandLinkSource: "FI numurs" },
    });
    expect(yes?.finlandLink).toEqual({ linked: "jā", source: "FI numurs" });
    const no = buildVinScanResultCard({
      id: "traficom",
      label: "Traficom",
      status: "none",
      flags: { finlandLinked: false, finlandLinkSource: "Traficom" },
    });
    expect(no?.finlandLink).toEqual({ linked: "nē", source: "Traficom" });
    expect(
      buildVinScanResultCard({
        id: "traficom",
        label: "Traficom",
        status: "unknown",
        summary: "Traficom captcha netika apieta",
      }),
    ).toBeNull();
  });

  it("apskates no detail nav piezīmes", () => {
    const card = buildVinScanResultCard({
      id: "esyn",
      label: "esyn.dk",
      status: "found",
      detail: "2026-09-15, izturēta, 198 579 km\n2026-01-28, izturēta, 188 528 km",
    });
    expect(card?.inspections).toHaveLength(2);
    expect(card?.notes).toEqual([]);
  });

  it("priekšskata «nosaukums · datums» rindas ir piezīmes, nevis atsaukumi", () => {
    const card = buildVinScanResultCard({ id: "autodna_precheck", label: "AutoDNA", status: "found", detail: "Foto arhīvs · 2021-03-02\nTikai teksts" });
    expect(card?.notes).toEqual(["Foto arhīvs · 2021-03-02"]);
    expect(JSON.stringify(card)).not.toMatch(/atsauk|recall/i);
  });
});
