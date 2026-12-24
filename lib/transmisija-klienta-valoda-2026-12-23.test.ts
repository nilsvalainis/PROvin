import { describe, expect, it } from "vitest";
import { extractCarverticalReport } from "@/lib/carvertical-report-extract";
import { translateDealerVehicleValue, translateVehicleSpecValue } from "@/lib/dealer-vehicle-value-i18n";

const tr = (s: string, lang: "lv" | "en" | "ru" | "de" = "lv") => translateDealerVehicleValue("transmission", s, lang);

describe("carVertical ātrumkārba klienta valodā (23.12)", () => {
  it.each([
    // Pilns apraksts (strādāja jau agrāk).
    ["7-speed automatic transmission for four-wheel drive vehicle (G1D)", "7 pakāpju automātiskā ātrumkārba pilnpiedziņas auto (G1D)"],
    // Apraksts aprauts PDF rindas beigās vai ar neparastu asti - agrāk viss palika angliski.
    ["7-speed automatic transmission for (G1D)", "7 pakāpju automātiskā ātrumkārba (G1D)"],
    ["7-speed automatic transmission for four-wheel (G1D)", "7 pakāpju automātiskā ātrumkārba (G1D)"],
    ["7-speed automatic trans. (G1D)", "7 pakāpju automātiskā ātrumkārba (G1D)"],
    ["7-speed automatic... (G1D)", "7 pakāpju automātiskā (G1D)"],
    ["7-speed automatic transmission for vehicles with start/stop (G1D) · PUZ", "7 pakāpju automātiskā ātrumkārba (G1D) · PUZ"],
    ["6-speed manual transmission with reinforced clutch (G0K)", "6 pakāpju manuālā ātrumkārba (G0K)"],
    ["7-speed dual clutch gearbox with oil cooler (G1C)", "7 pakāpju divsajūgu ātrumkārba (G1C)"],
    ["8-speed automatic transmission for four-wheel drive with hybrid module (G1G)", "8 pakāpju automātiskā ātrumkārba, pilnpiedziņa (G1G)"],
  ])("%s", (raw, lv) => {
    expect(tr(raw)).toBe(lv);
    expect(tr(raw, "ru")).toMatch(/ступенчат/);
    expect(tr(raw, "ru")).not.toMatch(/speed|transmission|for |with/);
    expect(tr(raw, "de")).not.toMatch(/speed|transmission|for |with/);
    expect(translateVehicleSpecValue("transmission", raw, "lv")).toBe(lv);
  });

  it("nesaprotams apraksts paliek oriģinālā, angļu atskaitē teksts nemainās", () => {
    expect(tr("Special gearbox with something (X1Y)")).toBe("Special gearbox with something (X1Y)");
    const en = "7-speed automatic transmission for vehicles with start/stop (G1D)";
    expect(tr(en, "en")).toBe(en);
  });

  it("aprakstu, kas PDF aplauzts uz nākamo rindu, nolasa veselu", () => {
    const text = [
      "carVertical",
      "Aprīkojums",
      "G1D7-speed automatic transmission for",
      "four-wheel drive vehicle",
      "3ZB3-point seat belts, outer rear",
    ].join("\n");
    const raw = extractCarverticalReport(text).vehicleInfo.transmission ?? "";
    expect(raw).toBe("7-speed automatic transmission for four-wheel drive vehicle (G1D)");
    expect(tr(raw)).toBe("7 pakāpju automātiskā ātrumkārba pilnpiedziņas auto (G1D)");
  });
});
