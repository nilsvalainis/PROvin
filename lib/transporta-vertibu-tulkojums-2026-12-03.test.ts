import { describe, expect, it } from "vitest";
import { translateDealerVehicleValue as t, translateFuelValue, translateVehicleSpecValue as spec } from "@/lib/dealer-vehicle-value-i18n";

describe("Transporta informācija: ātrumkārba (03.12, «Tulkot visu klientam»)", () => {
  it("pamatvērtības", () => {
    expect(t("transmission", "Continuously Variable Transmission", "lv")).toBe("Variators (CVT)");
    expect(t("transmission", "Automatic", "lv")).toBe("automātiskā");
    expect(t("transmission", "Manual", "lv")).toBe("manuālā");
    expect(t("transmission", "Manual gearbox", "lv")).toBe("manuālā ātrumkārba");
    expect(t("transmission", "DSG", "lv")).toBe("robotizētā ar divkāršu sajūgu (DSG)");
    expect(t("transmission", "Dual clutch", "lv")).toBe("robotizētā ar divkāršu sajūgu (DSG)");
    expect(t("transmission", "Sequential", "lv")).toBe("sekvenciālā");
    expect(t("transmission", "AUT", "lv")).toBe("automātiskā");
    expect(t("transmission", "MECH", "lv")).toBe("manuālā");
  });
  it("zīmolu nosaukumi paliek, apraksts tulkots", () => {
    expect(t("transmission", "AUTOMATIC (Steptronic)", "lv")).toBe("automātiskā (Steptronic)");
    expect(t("transmission", "Auto 8speed (Geartronic)", "lv")).toContain("Geartronic");
    expect(t("transmission", "MHZ (G0C : 5-speed manual transmission)", "lv")).toBe("MHZ (G0C : 5 pakāpju manuālā ātrumkārba)");
    expect(t("transmission", "Electric Transmission (Automatic)", "lv")).toBe("elektriskā ātrumkārba (automātiskā)");
    expect(t("transmission", "RHU (G1G : 8-speed automatic transmission for four-wheel drive vehicle)", "lv")).toBe(
      "RHU (G1G : 8 pakāpju automātiskā ātrumkārba pilnpiedziņas auto)",
    );
  });
  it("neatpazīts paliek oriģinālā; kodi neskarti", () => {
    expect(t("transmission", "UAH", "lv")).toBe("UAH");
    expect(t("transmission", "(TF-80SC)", "lv")).toBe("(TF-80SC)");
    expect(t("transmission", "Rocket Gearbox", "lv")).toBe("Rocket ātrumkārba".replace("ātrumkārba", "Gearbox"));
  });
  it("citas valodas", () => {
    expect(t("transmission", "Continuously Variable Transmission", "de")).toBe("stufenloses Getriebe (CVT)");
    expect(t("transmission", "Manual", "ru")).toBe("механическая");
    expect(t("transmission", "Automatic", "en")).toBe("automatic");
  });
});

describe("Transporta informācija: piedziņa", () => {
  it.each([
    ["AWD", "pilnpiedziņa"],
    ["4WD", "pilnpiedziņa"],
    ["All-wheel Drive", "pilnpiedziņa"],
    ["Four Wheel Drive", "pilnpiedziņa"],
    ["FWD", "priekšpiedziņa"],
    ["Front-Wheel Drive", "priekšpiedziņa"],
    ["RWD", "aizmugures piedziņa"],
    ["Rear-Wheel Drive", "aizmugures piedziņa"],
    ["xDrive", "pilnpiedziņa (xDrive)"],
    ["QUATTRO", "pilnpiedziņa (quattro)"],
    ["4MATIC", "pilnpiedziņa (4MATIC)"],
    ["4MATIC All-Wheel Drive", "4MATIC pilnpiedziņa"],
    ["Four wheel drive (1X1)", "pilnpiedziņa (1X1)"],
    ["PERMANENT ALL-WHEEL DRIVE (ZG2)", "pastāvīgā pilnpiedziņa (ZG2)"],
    ["2WD", "divu riteņu piedziņa"],
  ])("%s -> %s", (raw, out) => {
    expect(t("drive", raw, "lv")).toBe(out);
  });
  it("Latvian paliek", () => {
    expect(t("drive", "Priekšējo riteņu piedziņa", "lv")).toBe("priekšpiedziņa");
  });
});

describe("Transporta informācija: virsbūve un tips", () => {
  it.each([
    ["Saloon", "sedans"],
    ["Sedan", "sedans"],
    ["Estate", "universālis"],
    ["Touring", "universālis"],
    ["Avant", "universālis"],
    ["Kombi", "universālis"],
    ["station-wagon", "universālis"],
    ["Wagon/Avant", "universālis"],
    ["Estate/Wagon", "universālis"],
    ["ESTATE/JEEP", "universālis/apvidus auto"],
    ["Hatchback", "hečbeks"],
    ["SUV", "apvidus auto (SUV)"],
    ["MPV", "minivens"],
    ["Coupe", "kupeja"],
    ["Convertible", "kabriolets"],
    ["Cabrio", "kabriolets"],
    ["Van", "furgons"],
    ["Panel van", "furgons"],
    ["Box Body/MPV", "furgons/minivens"],
    ["Pickup", "pikaps"],
    ["Bus", "autobuss"],
    ["Crossover", "krosoveris"],
    ["Touring (5 Doors)", "universālis (5 durvis)"],
    ["4 Door Estate", "4 durvju universālis"],
    ["Estate (Cross Country)", "universālis (Cross Country)"],
  ])("body %s -> %s", (raw, out) => {
    expect(t("body", raw, "lv")).toBe(out);
  });
  it("neatpazīts modelis / šasija paliek", () => {
    expect(t("body", "MEGANE E-TECH (BCB)", "lv")).toBe("MEGANE E-TECH (BCB)");
    expect(t("body", "Body style variant 2", "lv")).toBe("Body style variant 2");
    expect(t("vehicleType", "XC21", "lv")).toBe("XC21");
    expect(t("vehicleType", "3' G21 Touring", "lv")).toBe("3' G21 Touring");
  });
  it("transportlīdzekļa tips M1 / N1", () => {
    expect(t("vehicleType", "M1", "lv")).toBe("vieglais automobilis (M1)");
    expect(t("vehicleType", "N1", "lv")).toBe("kravas automobilis (N1)");
    expect(t("vehicleType", "Sedan, M1 category", "lv")).toBe("sedans, M1 kategorija");
    expect(t("vehicleType", "Vieglais plašlietojuma (M1)", "lv")).toBe("Vieglais plašlietojuma (M1)");
  });
});

describe("Transporta informācija: stūre", () => {
  it.each([
    ["left", "kreisā stūre"],
    ["LEFT", "kreisā stūre"],
    ["Left-hand steering", "kreisā stūre"],
    ["LHD", "kreisā stūre"],
    ["Left hand drive", "kreisā stūre"],
    ["left (L)", "kreisā stūre"],
    ["LEFT (Europe)", "kreisā stūre"],
    ["Right", "labā stūre"],
    ["RHD", "labā stūre"],
  ])("%s -> %s", (raw, out) => {
    expect(t("steeringSide", raw, "lv")).toBe(out);
  });
  it("citas valodas", () => {
    expect(t("steeringSide", "left", "de")).toBe("Linkslenker");
    expect(t("steeringSide", "Right", "en")).toBe("right-hand drive");
  });
});

describe("Transporta informācija: degviela", () => {
  it.each([
    ["Mild Hybrid", "viegls hibrīds (MHEV)"],
    ["Elhybrid diesel", "dīzeļa hibrīds"],
    ["PETROL/PLUG-IN HYBRID ELECTRIC", "benzīns/PHEV"],
    ["Elektrība", "elektro"],
    ["No fuel", "bez degvielas"],
    ["Petrol, Electric", "benzīns/elektro"],
  ])("%s -> %s", (raw, out) => {
    expect(translateFuelValue(raw, "lv")).toBe(out);
  });
});

describe("translateVehicleSpecValue (TheCarApi, CheckThisReg, auto-records)", () => {
  it("pirmais burts liels, kodi un nezināmais neskarti", () => {
    expect(spec("transmission", "Automatic", "lv")).toBe("Automātiskā");
    expect(spec("drive", "AWD", "lv")).toBe("Pilnpiedziņa");
    expect(spec("body", "Wagon", "lv")).toBe("Universālis");
    expect(spec("steering", "left", "lv")).toBe("Kreisā stūre");
    expect(spec("fuel", "Diesel", "lv")).toBe("Dīzelis");
    expect(spec("transmission", "XYZ-9", "lv")).toBe("XYZ-9");
  });
  it("krāsa: tikai pamatnosaukumi, zīmolu nosaukumi paliek", () => {
    expect(spec("color", "Black", "lv")).toBe("Melns");
    expect(spec("color", "dark blue", "lv")).toBe("Tumši zils");
    expect(spec("color", "Grey", "de")).toBe("Grau");
    expect(spec("color", "Caviar Metallic", "lv")).toBe("Caviar Metallic");
    expect(spec("color", "Alpinweiss 3", "lv")).toBe("Alpinweiss 3");
  });
});

describe("OEM būvlapas apraksti", () => {
  it("DCT / T/M / 2WD", () => {
    expect(t("transmission", "M56U-HD335424 : DCT - 7 SPEED 2WD", "lv")).toBe("M56U-HD335424 : divsajūgu (DCT) - 7 pakāpju divu riteņu piedziņa");
  });
});

describe("TheCarApi krāsas atslēga", () => {
  it("carcolor.silver", () => {
    expect(spec("color", "carcolor.silver", "lv")).toBe("Sudrabs");
  });
});
