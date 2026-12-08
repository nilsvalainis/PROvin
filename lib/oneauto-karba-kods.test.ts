import { describe, expect, it } from "vitest";
import { oneautoPowertrainToVehicleInfo } from "@/lib/oneauto-to-auto-records";

describe("OneAuto kārba", () => {
  it("kārbas kods neiet Ātrumkārba laukā", () => {
    const r = oneautoPowertrainToVehicleInfo([{ label: "oem_transmission", value: "RHE" }]);
    expect(r.vehicleInfo.transmission ?? "").toBe("");
    expect(r.leftovers.some((l) => l.value === "RHE")).toBe(true);
  });
  it("apraksts paliek un uzvar kodu", () => {
    const r = oneautoPowertrainToVehicleInfo([
      { label: "oem_transmission", value: "RHE" },
      { label: "transmission desc", value: "8 Speed Automatic" },
    ]);
    expect(r.vehicleInfo.transmission).toBe("8 Speed Automatic");
  });
  it("CODE (apraksts) formāts paliek", () => {
    const r = oneautoPowertrainToVehicleInfo([{ label: "transmission", value: "RHE (8 Speed Automatic)" }]);
    expect(r.vehicleInfo.transmission).toBe("RHE (8 Speed Automatic)");
  });
});
