import { describe, expect, it } from "vitest";
import { CLIENT_REPORT_LANGS } from "@/lib/client-report-i18n";
import { translateDealerVehicleValue, translateFuelValue } from "@/lib/dealer-vehicle-value-i18n";

const LONG_DASHES = /[\u2013\u2014]/;

describe("translateDealerVehicleValue", () => {
  it("keeps VIN, codes, dates and model names unchanged", () => {
    expect(translateDealerVehicleValue("vinCode", "WBAJB11080B123456", "lv")).toBe("WBAJB11080B123456");
    expect(translateDealerVehicleValue("engineCode", "N57D30A", "ru")).toBe("N57D30A");
    expect(translateDealerVehicleValue("model", "BMW 650i Coupe", "lv")).toBe("BMW 650i Coupe");
    expect(translateDealerVehicleValue("productionDate", "12.03.2014", "de")).toBe("12.03.2014");
  });

  it("localizes generic gearbox, body, drive, fuel and colour values", () => {
    expect(translateDealerVehicleValue("transmission", "automatic", "lv")).toBe("automātiskā");
    expect(translateDealerVehicleValue("transmission", "automatic", "ru")).toBe("автоматическая");
    expect(translateDealerVehicleValue("transmission", "automatic", "de")).toBe("Automatik");
    expect(translateDealerVehicleValue("drive", "all-wheel drive", "lv")).toBe("pilnpiedziņa");
    expect(translateDealerVehicleValue("body", "coupe", "de")).toBe("Coupé");
    expect(translateDealerVehicleValue("fuel", "petrol", "lv")).toBe("benzīns");
    expect(translateDealerVehicleValue("interior", "Leather Black", "lv")).toMatch(/āda/i);
    expect(translateDealerVehicleValue("color", "Night Black metallic", "ru")).toMatch(/чёрн/i);
  });

  it("localizes power units and country names", () => {
    expect(translateDealerVehicleValue("power", "250 kW / 340 hp", "lv")).toContain("ZS");
    expect(translateDealerVehicleValue("power", "250 kW / 340 hp", "en")).toContain("hp");
    expect(translateDealerVehicleValue("power", "250 kW / 340 hp", "de")).toContain("PS");
    expect(translateDealerVehicleValue("power", "250 kW / 340 hp", "ru")).toMatch(/кВт|л\.с\./);
    expect(translateDealerVehicleValue("countryRegion", "Finland", "lv")).toBe("Somija");
    expect(translateDealerVehicleValue("countryRegion", "Somija", "en")).toMatch(/Finland/i);
  });

  it("never emits long dashes in any language", () => {
    for (const lang of CLIENT_REPORT_LANGS) {
      const out = [
        translateDealerVehicleValue("transmission", "7-speed automatic dual-clutch transmission", lang),
        translateDealerVehicleValue("interior", "Leather Black", lang),
        translateDealerVehicleValue("color", "Night Black metallic", lang),
      ].join(" ");
      expect(LONG_DASHES.test(out), lang).toBe(false);
    }
  });

  it("zirgspēku vienību jebkurā reģistrā („102 Zs”) LV raksta „ZS”, kW neskar", () => {
    expect(translateDealerVehicleValue("power", "102 Zs", "lv")).toBe("102 ZS");
    expect(translateDealerVehicleValue("power", "75 kW (102 zs)", "lv")).toBe("75 kW (102 ZS)");
    expect(translateDealerVehicleValue("power", "110 kW / 150 PS", "lv")).toBe("110 kW / 150 ZS");
    expect(translateDealerVehicleValue("power", "250 kW / 340 HP", "lv")).toBe("250 kW / 340 ZS");
    expect(translateDealerVehicleValue("power", "102 Zs", "en")).toBe("102 hp");
    expect(translateDealerVehicleValue("power", "102 Zs", "de")).toBe("102 PS");
    expect(translateDealerVehicleValue("power", "75 kW", "lv")).toBe("75 kW");
  });

  it("variators (CVT), apvidus auto un N pakāpju automātiskā", () => {
    expect(translateDealerVehicleValue("transmission", "Continuously Variable", "lv")).toBe("Variators (CVT)");
    expect(translateDealerVehicleValue("transmission", "Continuously Variable Transmission", "lv")).toBe(
      "Variators (CVT)",
    );
    expect(translateDealerVehicleValue("transmission", "CVT", "lv")).toBe("Variators (CVT)");
    expect(translateDealerVehicleValue("vehicleType", "Off-road vehicle", "lv")).toBe("Apvidus auto");
    expect(translateDealerVehicleValue("transmission", "9-speed automatic", "lv")).toBe("9 pakāpju automātiskā");
    expect(translateDealerVehicleValue("transmission", "6 speed automatic transmission", "lv")).toBe(
      "6 pakāpju automātiskā ātrumkārba",
    );
  });

  it("kārbai nekad neatgriež pustulkojumu („Continuously Variable ātrumkārba”)", () => {
    expect(translateDealerVehicleValue("transmission", "Rocket Transmission", "lv")).toBe("Rocket Transmission");
    expect(translateDealerVehicleValue("transmission", "8-speed Steptronic", "lv")).toBe("8 pakāpju Steptronic");
    expect(translateDealerVehicleValue("transmission", "automatic transmission", "lv")).toBe("automātiskā ātrumkārba");
  });
});

describe("dīlera vērtību valoda (Nils 22.11: Saloon, Āda combination, PALLADIUMSILBER)", () => {
  it("virsbūve, salons, krāsa un kārba bez jaukta EN/LV", () => {
    expect(translateDealerVehicleValue("body", "Saloon", "lv")).toBe("sedans");
    expect(translateDealerVehicleValue("body", "SUV", "lv")).toBe("apvidus auto (SUV)");
    expect(translateDealerVehicleValue("interior", "Leather combination - black/anthracite (701A)", "lv")).toBe(
      "ādas kombinācija - melns/antracīts (701A)",
    );
    expect(translateDealerVehicleValue("color", "PALLADIUMSILBER - METALLICLACK", "lv")).toBe(
      "Palladiumsilber - metāliskā",
    );
    expect(translateDealerVehicleValue("color", "VERMILIONROT METALLIC", "lv")).toBe("Vermilionrot metāliskā");
    expect(translateDealerVehicleValue("color", "WHITE PEARL", "lv")).toBe("perlamutra balts");
    expect(translateDealerVehicleValue("interior", "LEDER NEVADA/SCHWARZ (LUSW)", "lv")).toBe("āda Nevada/melns (LUSW)");
    expect(translateDealerVehicleValue("transmission", "automatic (7-SPEED AUTOMATIC TRANSMISSION)", "lv")).toBe(
      "automātiskā (7 pakāpju)",
    );
  });
});

describe("18.12 Urus EN PDF - tilpums un degviela", () => {
  it("«4,0 l» EN ar punktu, LV/DE ar komatu, RU «л»", () => {
    expect(translateDealerVehicleValue("displacement", "4,0 l", "en")).toBe("4.0 l");
    expect(translateDealerVehicleValue("displacement", "4.0 l", "lv")).toBe("4,0 l");
    expect(translateDealerVehicleValue("displacement", "4,0 l", "de")).toBe("4,0 l");
    expect(translateDealerVehicleValue("displacement", "4,0 l", "ru")).toBe("4,0 л");
  });

  it("CSDD «Elektrība un benzīns» - tas pats nosaukums kā CSDD tabulā", () => {
    expect(translateFuelValue("Elektrība un benzīns", "en")).toBe("electricity and petrol");
    expect(translateFuelValue("Elektrība un benzīns", "lv")).toBe("elektrība un benzīns");
    expect(translateFuelValue("PETROL/ELECTRIC", "en")).toBe("petrol/electric");
  });
});
